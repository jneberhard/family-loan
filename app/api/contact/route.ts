import { NextResponse } from "next/server";
import { Resend } from "resend";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const limit = await checkRateLimit({
      scope: "contact-ip",
      identity: getClientIp(request),
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const subject = String(body.subject ?? "").trim().replace(/[\r\n]+/g, " ");
    const message = String(body.message ?? "").trim();
    const website = String(body.website ?? "").trim();

    if (website) return NextResponse.json({ ok: true });
    if (!name || name.length > 100) {
      return NextResponse.json({ error: "Enter your name." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (!subject || subject.length > 120) {
      return NextResponse.json({ error: "Choose a valid subject." }, { status: 400 });
    }
    if (message.length < 20 || message.length > 5000) {
      return NextResponse.json(
        { error: "Your message must contain between 20 and 5,000 characters." },
        { status: 400 },
      );
    }

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Contact email is not configured yet." },
        { status: 503 },
      );
    }

    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL ?? "Family Loan Ledger <onboarding@resend.dev>",
      to: [process.env.CONTACT_TO_EMAIL ?? "jreberhard3@gmail.com"],
      replyTo: email,
      subject: `[Family Loan Ledger contact] ${subject}`,
      text: [
        `Name: ${name}`,
        `Email: ${email}`,
        `Subject: ${subject}`,
        "",
        message,
      ].join("\n"),
    });

    if (error) {
      console.error("Resend contact error:", error.name);
      return NextResponse.json(
        { error: "Your message could not be sent. Please try again." },
        { status: 502 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Your message could not be sent. Please try again." },
      { status: 500 },
    );
  }
}
