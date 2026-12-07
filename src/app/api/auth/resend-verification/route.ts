import { NextRequest, NextResponse } from "next/server";
import { getAppBaseUrl, isEmailConfigured } from "@/lib/mailer";
import { ensureNeonSchema } from "@/lib/neon";
import { issueAndSendVerificationChallenge } from "@/lib/verification";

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
      { ok: false, error: "SMTP email delivery is not configured on the server." },
      { status: 503 }
    );
  }

  try {
    const pool = await ensureNeonSchema();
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
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "No account found with that email address." },
        { status: 404 }
      );
    }

    if (user.approvalStatus === "suspended") {
      return NextResponse.json(
        { ok: false, error: "This account has been suspended by an administrator." },
        { status: 403 }
      );
    }

    if (user.emailVerified) {
      return NextResponse.json({
        ok: true,
        alreadyVerified: true,
        message: "This email address is already verified. You can sign in now."
      });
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
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - latestTs)) / 1000);
      return NextResponse.json(
        { ok: false, error: `Please wait ${waitSec}s before requesting another verification email.` },
        { status: 429 }
      );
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
          error: sent.error || "Unable to send verification email right now. Check SMTP configuration."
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
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to resend verification email" },
      { status: 500 }
    );
  }
}
