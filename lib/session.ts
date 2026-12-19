import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isUserAllowedOnCurrentPlan } from "@/lib/billing";

export type Session = {
  userId: string;
  familyId?: string;
  role: "SUPER_USER" | "ADMIN" | "CHILD";
  accountId?: string;
  name: string;
  sessionVersion: number;
  mustChangePassword: boolean;
  mfaVerified?: boolean;
};

const cookieName =
  process.env.NODE_ENV === "production"
    ? "__Host-family-loan-session-v3"
    : "family-loan-session-v3";
const sessionCookieNames = [
  "family-loan-session-v3",
  "__Host-family-loan-session-v3",
  "family-loan-session-v2",
  "__Host-family-loan-session-v2",
] as const;
type SessionChannel = "browser" | "mobile";
const sessionDurationMs = 24 * 60 * 60 * 1000;

function key() {
  const value = process.env.SESSION_SECRET;
  if (!value && process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is required in production.");
  }
  return new TextEncoder().encode(value ?? "development-only-session-secret-change-me");
}

async function issueSessionToken(session: Session, channel: SessionChannel) {
  const id = randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionDurationMs);
  const token = await new SignJWT({ ...session, channel })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(id)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(key());
  // Both channels use the existing session table so rollout needs no schema change.
  const retentionCutoff = new Date(now.getTime() - 30 * sessionDurationMs);
  await prisma.mobileSession.deleteMany({
    where: { OR: [{ expiresAt: { lt: retentionCutoff } }, { revokedAt: { lt: retentionCutoff } }] },
  });
  await prisma.mobileSession.create({ data: { id, userId: session.userId, expiresAt } });
  return token;
}

export function createMobileSessionToken(session: Session) {
  return issueSessionToken(session, "mobile");
}

async function verifySessionToken(token: string, channel: SessionChannel): Promise<(JWTPayload & { userId: string; jti: string }) | null> {
  try {
    const { payload } = await jwtVerify(token, key(), {
      algorithms: ["HS256"],
      requiredClaims: ["exp", "jti"],
    });
    // Accept existing database-backed native tokens until their normal expiry.
    if (payload.channel !== channel && !(channel === "mobile" && payload.channel === undefined)) return null;
    if (typeof payload.userId !== "string" || typeof payload.jti !== "string") return null;
    return { ...payload, userId: payload.userId, jti: payload.jti };
  } catch {
    return null;
  }
}

export async function createSession(session: Session) {
  const store = await cookies();
  await revokeSessionToken(store.get(cookieName)?.value, "browser");
  const token = await issueSessionToken(session, "browser");
  store.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export async function getSession(): Promise<Session | null> {
  const authorization = (await headers()).get("authorization");
  const bearerToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const token = bearerToken ?? (await cookies()).get(cookieName)?.value;
  if (!token) return null;
  try {
    const payload = await verifySessionToken(token, bearerToken ? "mobile" : "browser");
    if (!payload || typeof payload.sessionVersion !== "number") return null;
    const activeSession = await prisma.mobileSession.findFirst({
      where: {
        id: payload.jti,
        userId: payload.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (!activeSession) return null;
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        name: true,
        role: true,
        familyId: true,
        sessionVersion: true,
        mustChangePassword: true,
        deletedAt: true,
        family: { select: { approvalStatus: true, plan: true, billingStatus: true, subscriptionPeriodEnd: true } },
        childAccount: { select: { id: true } },
      },
    });
    if (!user || user.deletedAt || user.sessionVersion !== payload.sessionVersion || user.role !== payload.role) return null;
    if (user.role !== "SUPER_USER" && user.family?.approvalStatus !== "APPROVED") return null;
    if (user.role !== "SUPER_USER" && user.family && !(await isUserAllowedOnCurrentPlan(user, user.family))) return null;
    return {
      userId: user.id,
      name: user.name,
      role: user.role,
      familyId: user.familyId ?? undefined,
      accountId: user.childAccount?.id,
      sessionVersion: user.sessionVersion,
      mustChangePassword: user.mustChangePassword,
      mfaVerified: payload.mfaVerified === true,
    };
  } catch {
    return null;
  }
}

async function revokeSessionToken(token: string | undefined, channel: SessionChannel) {
  if (!token) return false;
  const payload = await verifySessionToken(token, channel);
  if (!payload) return false;
  const result = await prisma.mobileSession.updateMany({
    where: { id: payload.jti, userId: payload.userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count === 1;
}

export async function revokeRequestSessions(request: Request) {
  const store = await cookies();
  const bearerToken = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  await revokeSessionToken(store.get(cookieName)?.value, "browser");
  await revokeSessionToken(bearerToken, "mobile");
}

export function expireSessionCookies(response: NextResponse) {
  sessionCookieNames.forEach((name) => {
    response.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: name.startsWith("__Host-"),
      path: "/",
      expires: new Date(0),
      maxAge: 0,
    });
  });
}

export async function requireSession() {
  const session = await getSession();
  if (!session) throw new Error("UNAUTHORIZED");
  return session;
}

export async function requireAdmin() {
  const session = await requireSession();
  if (session.mustChangePassword || session.role !== "ADMIN" || !session.familyId) {
    throw new Error("FORBIDDEN");
  }
  return session as Session & { familyId: string; role: "ADMIN" };
}

export async function requireSuperUser() {
  const session = await requireSession();
  if (session.mustChangePassword || session.role !== "SUPER_USER" || !session.mfaVerified) throw new Error("FORBIDDEN");
  return session as Session & { role: "SUPER_USER" };
}
