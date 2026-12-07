import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  try {
    const pool = await ensureNeonSchema();
    const res = await pool.query(
      `SELECT id, user_id AS "userId", requested_tier AS "requestedTier", billing_cycle AS "billingCycle",
              payment_reference AS "paymentReference", notes, status, admin_notes AS "adminNotes",
              reviewed_at AS "reviewedAt", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM plan_upgrade_requests
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [authUser.id]
    );
    return NextResponse.json({ ok: true, requests: res.rows });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load upgrade requests" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return NextResponse.json(
      { ok: false, error: "Sign in required before submitting a plan upgrade request." },
      { status: 401 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    requestedTier?: string;
    billingCycle?: string;
    paymentReference?: string;
    notes?: string;
  };

  const requestedTier = String(body.requestedTier ?? "").trim().toLowerCase();
  const billingCycle = body.billingCycle === "monthly" ? "monthly" : "annual";

  if (!requestedTier || requestedTier === "free") {
    return NextResponse.json({ ok: false, error: "Select a paid package tier to request." }, { status: 400 });
  }
  if (authUser.planTier === requestedTier) {
    return NextResponse.json(
      { ok: false, error: `Your account is already active on ${requestedTier}.` },
      { status: 409 }
    );
  }

  try {
    const pool = await ensureNeonSchema();
    const pkgRes = await pool.query(
      "SELECT tier FROM package_plans WHERE tier = $1 AND is_active = TRUE LIMIT 1",
      [requestedTier]
    );
    if (pkgRes.rows.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Selected package tier is unavailable or inactive." },
        { status: 400 }
      );
    }

    const pendingRes = await pool.query(
      "SELECT id FROM plan_upgrade_requests WHERE user_id = $1 AND status = 'pending' LIMIT 1",
      [authUser.id]
    );
    if (pendingRes.rows.length > 0) {
      return NextResponse.json(
        { ok: false, error: "You already have a pending plan upgrade request awaiting Superadmin review." },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const reqId = `upg_${crypto.randomUUID()}`;
    await pool.query(
      `INSERT INTO plan_upgrade_requests
         (id, user_id, requested_tier, billing_cycle, payment_reference, notes, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8)`,
      [
        reqId,
        authUser.id,
        requestedTier,
        billingCycle,
        body.paymentReference?.trim() || null,
        body.notes?.trim() || null,
        now,
        now
      ]
    );

    return NextResponse.json({
      ok: true,
      request: {
        id: reqId,
        userId: authUser.id,
        requestedTier,
        billingCycle,
        paymentReference: body.paymentReference?.trim() || null,
        notes: body.notes?.trim() || null,
        status: "pending",
        createdAt: now,
        updatedAt: now
      }
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to submit upgrade request" },
      { status: 500 }
    );
  }
}
