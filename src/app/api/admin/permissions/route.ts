import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireSuperadmin, type UserPermissionOverrides } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const authCheck = await requireSuperadmin(req);
  if (!authCheck.ok) return authCheck.response;

  const body = (await req.json().catch(() => ({}))) as {
    kind?: "user_permissions" | "create_share" | "update_share" | "delete_share";
    userId?: string;
    permissions?: UserPermissionOverrides;
    shareId?: string;
    ownerUserId?: string;
    sharedWithEmail?: string;
    householdName?: string;
    accessLevel?: "viewer" | "editor" | "manager";
    status?: "active" | "pending" | "revoked";
    canEditBills?: boolean;
    canManageAppliances?: boolean;
    canExportReports?: boolean;
  };

  const pool = await ensureNeonSchema();
  const now = new Date().toISOString();

  if (body.kind === "user_permissions") {
    const userId = String(body.userId ?? "").trim();
    if (!userId) {
      return NextResponse.json({ ok: false, error: "userId is required." }, { status: 400 });
    }
    const cleanPerms: UserPermissionOverrides = {};
    const p = body.permissions ?? {};
    if (typeof p.unlimitedHouseholds === "boolean") cleanPerms.unlimitedHouseholds = p.unlimitedHouseholds;
    if (typeof p.cloudSync === "boolean") cleanPerms.cloudSync = p.cloudSync;
    if (typeof p.sharedMembers === "boolean") cleanPerms.sharedMembers = p.sharedMembers;
    if (typeof p.landlordSplitReports === "boolean") cleanPerms.landlordSplitReports = p.landlordSplitReports;
    if (typeof p.multiYearAnalytics === "boolean") cleanPerms.multiYearAnalytics = p.multiYearAnalytics;

    const res = await pool.query(
      "UPDATE users SET permissions_json = $1, updated_at = $2 WHERE id = $3",
      [JSON.stringify(cleanPerms), now, userId]
    );
    if ((res.rowCount ?? 0) === 0) {
      return NextResponse.json({ ok: false, error: "User not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, userId, permissions: cleanPerms });
  }

  if (body.kind === "create_share") {
    const ownerUserId = String(body.ownerUserId ?? "").trim();
    const sharedWithEmail = String(body.sharedWithEmail ?? "").trim().toLowerCase();
    const householdName = String(body.householdName ?? "").trim() || "Primary Household";
    const accessLevel =
      body.accessLevel === "manager" || body.accessLevel === "editor" ? body.accessLevel : "viewer";

    if (!ownerUserId || !sharedWithEmail || !sharedWithEmail.includes("@")) {
      return NextResponse.json(
        { ok: false, error: "Owner user and valid recipient email are required." },
        { status: 400 }
      );
    }

    const shareId = `shr_${crypto.randomUUID()}`;
    await pool.query(
      `INSERT INTO household_shares
         (id, owner_user_id, shared_with_email, household_name, access_level, status,
          can_edit_bills, can_manage_appliances, can_export_reports, granted_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'active', $6, $7, $8, $9, $10, $10)`,
      [
        shareId,
        ownerUserId,
        sharedWithEmail,
        householdName,
        accessLevel,
        Boolean(body.canEditBills ?? accessLevel !== "viewer"),
        Boolean(body.canManageAppliances ?? accessLevel !== "viewer"),
        Boolean(body.canExportReports ?? true),
        authCheck.user.email,
        now
      ]
    );
    return NextResponse.json({ ok: true, id: shareId });
  }

  if (body.kind === "update_share") {
    const shareId = String(body.shareId ?? "").trim();
    if (!shareId) {
      return NextResponse.json({ ok: false, error: "shareId is required." }, { status: 400 });
    }
    const status =
      body.status === "pending" || body.status === "revoked" ? body.status : "active";
    const accessLevel =
      body.accessLevel === "manager" || body.accessLevel === "editor" ? body.accessLevel : "viewer";
    await pool.query(
      `UPDATE household_shares
       SET status = $1, access_level = $2,
           can_edit_bills = $3, can_manage_appliances = $4, can_export_reports = $5, updated_at = $6
       WHERE id = $7`,
      [
        status,
        accessLevel,
        Boolean(body.canEditBills),
        Boolean(body.canManageAppliances),
        Boolean(body.canExportReports),
        now,
        shareId
      ]
    );
    return NextResponse.json({ ok: true, shareId, status });
  }

  if (body.kind === "delete_share") {
    const shareId = String(body.shareId ?? "").trim();
    if (!shareId) {
      return NextResponse.json({ ok: false, error: "shareId is required." }, { status: 400 });
    }
    await pool.query("DELETE FROM household_shares WHERE id = $1", [shareId]);
    return NextResponse.json({ ok: true, deletedId: shareId });
  }

  return NextResponse.json({ ok: false, error: "Invalid permissions action kind." }, { status: 400 });
}
