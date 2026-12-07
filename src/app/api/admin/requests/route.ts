import { NextRequest, NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";

const VALID_INQUIRY_STATUSES = new Set(["new", "in_review", "approved", "resolved", "rejected"]);

export async function POST(req: NextRequest) {
  const authCheck = await requireSuperadmin(req);
  if (!authCheck.ok) return authCheck.response;

  const body = (await req.json().catch(() => ({}))) as {
    kind?: "upgrade" | "inquiry";
    requestId?: string;
    inquiryId?: string;
    decision?: "approved" | "rejected";
    status?: string;
    adminNotes?: string;
  };

  const now = new Date().toISOString();
  const adminNotes = body.adminNotes?.trim() || null;
  const pool = await ensureNeonSchema();

  if (body.kind === "upgrade") {
    const requestId = String(body.requestId ?? "").trim();
    const decision = body.decision;
    if (!requestId || (decision !== "approved" && decision !== "rejected")) {
      return NextResponse.json(
        { ok: false, error: "requestId and decision ('approved' | 'rejected') are required." },
        { status: 400 }
      );
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const reqRes = await client.query<{
        id: string;
        user_id: string;
        requested_tier: string;
      }>("SELECT id, user_id, requested_tier FROM plan_upgrade_requests WHERE id = $1 FOR UPDATE", [
        requestId
      ]);

      if (reqRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ ok: false, error: "Upgrade request not found." }, { status: 404 });
      }

      const target = reqRes.rows[0];
      await client.query(
        `UPDATE plan_upgrade_requests
         SET status = $1, admin_notes = $2, reviewed_by = $3, reviewed_at = $4, updated_at = $4
         WHERE id = $5`,
        [decision, adminNotes, authCheck.user.email, now, requestId]
      );

      if (decision === "approved") {
        await client.query(
          `UPDATE users
           SET plan_tier = $1, approval_status = 'approved', updated_at = $2
           WHERE id = $3`,
          [target.requested_tier, now, target.user_id]
        );
      }

      await client.query("COMMIT");
      return NextResponse.json({
        ok: true,
        kind: "upgrade",
        requestId,
        decision,
        activatedTier: decision === "approved" ? target.requested_tier : undefined
      });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : "Failed to process upgrade approval" },
        { status: 500 }
      );
    } finally {
      client.release();
    }
  }

  if (body.kind === "inquiry") {
    const inquiryId = String(body.inquiryId ?? "").trim();
    const status = String(body.status ?? "").trim();
    if (!inquiryId || !VALID_INQUIRY_STATUSES.has(status)) {
      return NextResponse.json(
        { ok: false, error: "Valid inquiryId and status are required." },
        { status: 400 }
      );
    }

    const res = await pool.query(
      `UPDATE customer_inquiries
       SET status = $1, admin_notes = $2, reviewed_by = $3, reviewed_at = $4, updated_at = $4
       WHERE id = $5`,
      [status, adminNotes, authCheck.user.email, now, inquiryId]
    );

    if ((res.rowCount ?? 0) === 0) {
      return NextResponse.json({ ok: false, error: "Customer inquiry not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, kind: "inquiry", inquiryId, status });
  }

  return NextResponse.json(
    { ok: false, error: "Unsupported request kind. Use 'upgrade' or 'inquiry'." },
    { status: 400 }
  );
}
