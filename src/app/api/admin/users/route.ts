import { NextRequest, NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";

const VALID_ROLES = new Set(["user", "superadmin"]);
const VALID_STATUSES = new Set(["pending", "approved", "suspended"]);

export async function POST(req: NextRequest) {
  const authCheck = await requireSuperadmin(req);
  if (!authCheck.ok) return authCheck.response;

  const body = (await req.json().catch(() => ({}))) as {
    userId?: string;
    role?: string;
    planTier?: string;
    approvalStatus?: string;
    emailVerified?: boolean;
  };

  const userId = String(body.userId ?? "").trim();
  if (!userId) {
    return NextResponse.json({ ok: false, error: "userId is required." }, { status: 400 });
  }
  if (body.role !== undefined && !VALID_ROLES.has(body.role)) {
    return NextResponse.json({ ok: false, error: "Invalid role." }, { status: 400 });
  }
  if (body.planTier !== undefined && (!body.planTier.trim() || body.planTier.length > 48)) {
    return NextResponse.json({ ok: false, error: "Invalid planTier." }, { status: 400 });
  }
  if (body.approvalStatus !== undefined && !VALID_STATUSES.has(body.approvalStatus)) {
    return NextResponse.json({ ok: false, error: "Invalid approvalStatus." }, { status: 400 });
  }

  if (
    userId === authCheck.user.id &&
    (body.role === "user" || body.approvalStatus === "suspended")
  ) {
    return NextResponse.json(
      { ok: false, error: "You cannot demote or suspend your own active superadmin account." },
      { status: 400 }
    );
  }

  try {
    const pool = await ensureNeonSchema();
    if (body.planTier !== undefined) {
      const pkg = await pool.query("SELECT tier FROM package_plans WHERE tier = $1", [body.planTier]);
      if (pkg.rows.length === 0) {
        return NextResponse.json({ ok: false, error: "Package tier does not exist." }, { status: 400 });
      }
    }
    const existing = await pool.query<{
      id: string;
      role: string;
      plan_tier: string;
      approval_status: string;
      email_verified: boolean;
      email_verified_at: string | null;
    }>(
      "SELECT id, role, plan_tier, approval_status, COALESCE(email_verified, FALSE) AS email_verified, email_verified_at FROM users WHERE id = $1",
      [userId]
    );

    if (existing.rows.length === 0) {
      return NextResponse.json({ ok: false, error: "User not found." }, { status: 404 });
    }

    const cur = existing.rows[0];
    const nextRole = body.role ?? cur.role;
    const nextTier = body.planTier ?? cur.plan_tier;
    const nextStatus = body.approvalStatus ?? cur.approval_status;
    const nextEmailVerified =
      typeof body.emailVerified === "boolean" ? body.emailVerified : Boolean(cur.email_verified);
    const now = new Date().toISOString();
    const nextVerifiedAt = nextEmailVerified ? cur.email_verified_at ?? now : null;

    await pool.query(
      `UPDATE users
       SET role = $1, plan_tier = $2, approval_status = $3, email_verified = $4, email_verified_at = $5, updated_at = $6
       WHERE id = $7`,
      [nextRole, nextTier, nextStatus, nextEmailVerified, nextVerifiedAt, now, userId]
    );

    if (nextStatus === "suspended") {
      await pool.query("DELETE FROM user_sessions WHERE user_id = $1", [userId]);
    }

    return NextResponse.json({
      ok: true,
      user: {
        id: userId,
        role: nextRole,
        planTier: nextTier,
        approvalStatus: nextStatus,
        emailVerified: nextEmailVerified,
        updatedAt: now
      }
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to update user" },
      { status: 500 }
    );
  }
}
