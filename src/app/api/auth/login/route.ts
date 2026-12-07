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

    const effectiveRole = resolveEffectiveRole(user.role, user.email);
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
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Sign in failed" },
      { status: 500 }
    );
  }
}
