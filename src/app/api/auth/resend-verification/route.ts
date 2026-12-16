import { NextRequest, NextResponse } from "next/server";
import { getAppBaseUrl, isEmailConfigured } from "@/lib/mailer";
import { ensureNeonSchema } from "@/lib/neon";
import { issueAndSendVerificationChallenge } from "@/lib/verification";
import { clientIp, consumeRateLimits, serverError, tooManyRequests } from "@/lib/security";

export const runtime = "nodejs";

const RESEND_COOLDOWN_MS = 45 * 1000;

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { email?: string };
  const email = String(body.email ?? "").trim().toLowerCase();

  if (!email || !email.includes("@")) {
    return NextResponse.json({ ok: false, error: "A valid email address is required." }, { status: 400 });
  }

  if (!isEmailConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Email delivery is not available right now." },
      { status: 503 }
    );
  }

  try {
    const pool = await ensureNeonSchema();
    const rate = await consumeRateLimits(pool, [
      { key: `resend:ip:${clientIp(req)}`, limit: 10, windowSec: 60 * 60 },
      { key: `resend:email:${email}`, limit: 5, windowSec: 60 * 60 },
    ]);
    if (rate.limited) return tooManyRequests(rate.retryAfterSec);

    // Same answer whether or not the address is registered, so this cannot be used to discover accounts.
    const genericSent = NextResponse.json({
      ok: true,
      emailSent: true,
      message: `If ${email} has an account waiting for verification, a fresh code is on its way.`
    });

    const userRes = await pool.query<{
      id: string;
      email: string;
      displayName: string;
      emailVerified: boolean;
      approvalStatus: string;
    }>(
      `SELECT id, email, display_name AS "displayName",
              COALESCE(email_verified, FALSE) AS "emailVerified",
              approval_status AS "approvalStatus"
       FROM users
       WHERE email = $1`,
      [email]
    );

    const user = userRes.rows[0];
    if (!user || user.approvalStatus === "suspended") {
      return genericSent;
    }

    if (user.emailVerified) {
      return genericSent;
    }

    const latestRes = await pool.query<{ createdAt: string }>(
      `SELECT created_at AS "createdAt"
       FROM email_verification_tokens
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [user.id]
    );
    const latestTs = latestRes.rows[0]?.createdAt ? Date.parse(latestRes.rows[0].createdAt) : 0;
    if (latestTs && Date.now() - latestTs < RESEND_COOLDOWN_MS) {
      // A code was sent moments ago; don't send another, and answer exactly as for any address.
      return genericSent;
    }

    const sent = await issueAndSendVerificationChallenge({
      pool,
      userId: user.id,
      email: user.email,
      displayName: user.displayName,
      baseUrl: getAppBaseUrl(req)
    });

    if (!sent.emailSent) {
      return NextResponse.json(
        {
          ok: false,
          error: "Unable to send the verification email right now. Please try again shortly."
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      emailSent: true,
      message: `A fresh verification code was sent to ${user.email}.`
    });
  } catch (err) {
    return serverError("auth/resend-verification", err, "Failed to resend the verification email.");
  }
}
