import { NextRequest, NextResponse } from "next/server";
import {
  createUserSession,
  normalizeApprovalStatus,
  normalizePlanTier,
  parsePermissionsJson,
  resolveEffectiveRole,
  verifyPassword
} from "@/lib/auth";
import { isEmailConfigured } from "@/lib/mailer";
import { ensureNeonSchema } from "@/lib/neon";
import { clientIp, consumeRateLimits, resetRateLimits, serverError, tooManyRequests } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  if (!email || !password) {
    return NextResponse.json({ ok: false, error: "Email and password are required." }, { status: 400 });
  }

  try {
    const pool = await ensureNeonSchema();
    const emailKey = `login:email:${email}`;
    const rate = await consumeRateLimits(pool, [
      { key: `login:ip:${clientIp(req)}`, limit: 30, windowSec: 15 * 60 },
      { key: emailKey, limit: 8, windowSec: 15 * 60 },
    ]);
    if (rate.limited) return tooManyRequests(rate.retryAfterSec);

    const res = await pool.query<{
      id: string;
      email: string;
      displayName: string;
      passwordHash: string;
      passwordSalt: string;
      role: string;
      planTier: string;
      approvalStatus: string;
      emailVerified: boolean;
      permissionsJson: string | null;
    }>(
      `SELECT id, email, display_name AS "displayName", password_hash AS "passwordHash",
              password_salt AS "passwordSalt", role, plan_tier AS "planTier",
              approval_status AS "approvalStatus",
              COALESCE(email_verified, FALSE) AS "emailVerified",
              permissions_json AS "permissionsJson"
       FROM users WHERE email = $1`,
      [email]
    );

    const user = res.rows[0];
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      return NextResponse.json({ ok: false, error: "Invalid email or password." }, { status: 401 });
    }

    const approvalStatus = normalizeApprovalStatus(user.approvalStatus);
    if (approvalStatus === "suspended") {
      return NextResponse.json(
        { ok: false, error: "This account has been suspended by an administrator." },
        { status: 403 }
      );
    }

    if (isEmailConfigured() && !user.emailVerified) {
      return NextResponse.json(
        {
          ok: false,
          requiresVerification: true,
          email: user.email,
          error: "Please verify your email address before signing in. Enter your 6-digit code or resend the verification email."
        },
        { status: 403 }
      );
    }

    await resetRateLimits(pool, [emailKey]);
    const effectiveRole = resolveEffectiveRole(user.role, user.email, Boolean(user.emailVerified));
    const planTier = normalizePlanTier(user.planTier);
    const now = new Date().toISOString();

    await pool.query(
      "UPDATE users SET last_login_at = $1, role = $2, updated_at = $1 WHERE id = $3",
      [now, effectiveRole, user.id]
    );

    const rawToken = await createUserSession(pool, user.id, now);

    return NextResponse.json({
      ok: true,
      token: rawToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: effectiveRole,
        planTier,
        approvalStatus,
        emailVerified: Boolean(user.emailVerified),
        permissions: parsePermissionsJson(user.permissionsJson)
      }
    });
  } catch (err) {
    return serverError("auth/login", err, "Sign in failed. Please try again.");
  }
}
