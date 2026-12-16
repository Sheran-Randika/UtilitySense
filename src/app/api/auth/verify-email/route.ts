import { NextRequest, NextResponse } from "next/server";
import {
  createUserSession,
  hashToken,
  normalizeApprovalStatus,
  normalizePlanTier,
  parsePermissionsJson,
  resolveEffectiveRole
} from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";
import { hashVerificationCode } from "@/lib/verification";
import { clientIp, consumeRateLimits, serverError, tooManyRequests } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    code?: string;
    token?: string;
  };
  const email = String(body.email ?? "").trim().toLowerCase();
  const code = String(body.code ?? "").trim();
  const rawLinkToken = String(body.token ?? "").trim();

  if (!rawLinkToken && (!email || !/^\d{6}$/.test(code))) {
    return NextResponse.json(
      { ok: false, error: "Provide a valid email and 6-digit verification code, or open a valid verification link." },
      { status: 400 }
    );
  }

  try {
    const pool = await ensureNeonSchema();
    // A 6-digit code has a million values: cap guesses per address and per IP.
    const rate = await consumeRateLimits(pool, [
      { key: `verify:ip:${clientIp(req)}`, limit: 30, windowSec: 15 * 60 },
      ...(rawLinkToken ? [] : [{ key: `verify:email:${email}`, limit: 6, windowSec: 15 * 60 }]),
    ]);
    if (rate.limited) return tooManyRequests(rate.retryAfterSec);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const tokenRes = rawLinkToken
        ? await client.query<{
            id: string;
            userId: string;
            email: string;
            expiresAt: string;
            usedAt: string | null;
          }>(
            `SELECT id, user_id AS "userId", email, expires_at AS "expiresAt", used_at AS "usedAt"
             FROM email_verification_tokens
             WHERE token_hash = $1
             ORDER BY created_at DESC
             LIMIT 1`,
            [hashToken(rawLinkToken)]
          )
        : await client.query<{
            id: string;
            userId: string;
            email: string;
            expiresAt: string;
            usedAt: string | null;
          }>(
            `SELECT id, user_id AS "userId", email, expires_at AS "expiresAt", used_at AS "usedAt"
             FROM email_verification_tokens
             WHERE email = $1 AND code_hash = $2
             ORDER BY created_at DESC
             LIMIT 1`,
            [email, hashVerificationCode(email, code)]
          );

      const challenge = tokenRes.rows[0];
      if (!challenge) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { ok: false, error: "Invalid verification code or link. Request a new verification email." },
          { status: 400 }
        );
      }

      if (challenge.usedAt) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { ok: false, error: "This verification code or link has already been used. Try signing in or resend a new code." },
          { status: 400 }
        );
      }

      const now = new Date().toISOString();
      if (challenge.expiresAt <= now) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { ok: false, expired: true, error: "Verification code expired. Please request a fresh verification email." },
          { status: 400 }
        );
      }

      await client.query(
        `UPDATE email_verification_tokens SET used_at = $1 WHERE id = $2`,
        [now, challenge.id]
      );

      const userRes = await client.query<{
        id: string;
        email: string;
        displayName: string;
        role: string;
        planTier: string;
        approvalStatus: string;
        permissionsJson: string | null;
      }>(
        `UPDATE users
         SET email_verified = TRUE,
             email_verified_at = COALESCE(email_verified_at, $1),
             last_login_at = $1,
             updated_at = $1
         WHERE id = $2
         RETURNING id, email, display_name AS "displayName", role,
                   plan_tier AS "planTier", approval_status AS "approvalStatus",
                   permissions_json AS "permissionsJson"`,
        [now, challenge.userId]
      );

      const user = userRes.rows[0];
      if (!user) {
        await client.query("ROLLBACK");
        return NextResponse.json({ ok: false, error: "User account no longer exists." }, { status: 404 });
      }

      const approvalStatus = normalizeApprovalStatus(user.approvalStatus);
      if (approvalStatus === "suspended") {
        await client.query("COMMIT");
        return NextResponse.json(
          { ok: false, error: "Email verified, but this account has been suspended by an administrator." },
          { status: 403 }
        );
      }

      const sessionToken = await createUserSession(client, user.id, now);
      await client.query("COMMIT");

      return NextResponse.json({
        ok: true,
        token: sessionToken,
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          role: resolveEffectiveRole(user.role, user.email, true),
          planTier: normalizePlanTier(user.planTier),
          approvalStatus,
          emailVerified: true,
          permissions: parsePermissionsJson(user.permissionsJson)
        }
      });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    return serverError("auth/verify-email", err, "Verification failed. Please try again.");
  }
}
