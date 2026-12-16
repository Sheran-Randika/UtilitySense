import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createUserSession, hashPassword } from "@/lib/auth";
import { getAppBaseUrl, isEmailConfigured } from "@/lib/mailer";
import { ensureNeonSchema } from "@/lib/neon";
import { issueAndSendVerificationChallenge } from "@/lib/verification";
import { clientIp, consumeRateLimits, serverError, tooManyRequests } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    displayName?: string;
    password?: string;
  };
  const email = String(body.email ?? "").trim().toLowerCase();
  const displayName = String(body.displayName ?? "").trim();
  const password = String(body.password ?? "");

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    !displayName ||
    displayName.length > 120 ||
    password.length < 8 ||
    password.length > 200
  ) {
    return NextResponse.json(
      { ok: false, error: "Valid email, display name, and password (8+ characters) are required." },
      { status: 400 }
    );
  }

  try {
    const pool = await ensureNeonSchema();
    const rate = await consumeRateLimits(pool, [{ key: `register:ip:${clientIp(req)}`, limit: 10, windowSec: 60 * 60 }]);
    if (rate.limited) return tooManyRequests(rate.retryAfterSec);

    const existingRes = await pool.query<{ emailVerified: boolean }>(
      `SELECT COALESCE(email_verified, FALSE) AS "emailVerified" FROM users WHERE email = $1`,
      [email]
    );
    if (existingRes.rows[0]) {
      if (!existingRes.rows[0].emailVerified && isEmailConfigured()) {
        return NextResponse.json(
          {
            ok: false,
            requiresVerification: true,
            email,
            error: "This email is already registered and awaiting verification. Enter your code or request a new email."
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { ok: false, error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const userId = `usr_${crypto.randomUUID()}`;
    const salt = crypto.randomBytes(16).toString("hex");
    const pwHash = hashPassword(password, salt);
    // Never grant admin at sign-up: an allow-listed address is elevated only after it is verified.
    const role = "user";
    const planTier = "free";
    const approvalStatus = "approved";
    const requireVerify = isEmailConfigured();

    await pool.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, role, plan_tier, approval_status, email_verified, email_verified_at, last_login_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        userId,
        email,
        displayName,
        pwHash,
        salt,
        role,
        planTier,
        approvalStatus,
        !requireVerify,
        requireVerify ? null : now,
        requireVerify ? null : now,
        now,
        now
      ]
    );

    if (requireVerify) {
      const sent = await issueAndSendVerificationChallenge({
        pool,
        userId,
        email,
        displayName,
        baseUrl: getAppBaseUrl(req)
      });
      return NextResponse.json({
        ok: true,
        requiresVerification: true,
        email,
        emailSent: sent.emailSent,
        message: sent.emailSent
          ? `Verification email sent to ${email}. Enter your 6-digit code or click the link in your inbox.`
          : "Account created, but email delivery failed. Click Resend Verification Email."
      });
    }

    const rawToken = await createUserSession(pool, userId, now);

    return NextResponse.json({
      ok: true,
      requiresVerification: false,
      token: rawToken,
      user: {
        id: userId,
        email,
        displayName,
        role,
        planTier,
        approvalStatus,
        emailVerified: true,
        permissions: {}
      }
    });
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "23505") {
      return NextResponse.json(
        { ok: false, error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    return serverError("auth/register", err, "Registration failed. Please try again.");
  }
}
