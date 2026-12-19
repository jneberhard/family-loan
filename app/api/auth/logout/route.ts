import { NextResponse } from "next/server";
import { expireSessionCookies, revokeRequestSessions } from "@/lib/session";

export async function POST(request: Request) {
  try {
    await revokeRequestSessions(request);
  } catch {
    return NextResponse.json(
      { error: "Unable to sign out securely. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = request.headers.get("accept")?.includes("text/html")
    ? NextResponse.redirect(new URL("/login", request.url), 303)
    : NextResponse.json({ ok: true });

  expireSessionCookies(response);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}
