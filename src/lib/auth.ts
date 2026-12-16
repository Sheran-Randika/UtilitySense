import crypto from "node:crypto";
import type { Pool, PoolClient } from "@neondatabase/serverless";
import { NextResponse, type NextRequest } from "next/server";
import { isEmailConfigured } from "@/lib/mailer";
import { ensureNeonSchema } from "@/lib/neon";

export type UserRole = "user" | "superadmin";
export type AccountPlanTier = string;
export type AccountApprovalStatus = "pending" | "approved" | "suspended";

export interface UserPermissionOverrides {
  unlimitedHouseholds?: boolean;
  cloudSync?: boolean;
  sharedMembers?: boolean;
  landlordSplitReports?: boolean;
  multiYearAnalytics?: boolean;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  planTier: AccountPlanTier;
  approvalStatus: AccountApprovalStatus;
  emailVerified: boolean;
  permissions: UserPermissionOverrides;
  expiresAt: string;
}

export function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function extractBearerToken(req: NextRequest): string {
  const auth = req.headers.get("authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

export function isSuperadminEmail(email: string): boolean {
  const raw = process.env.SUPERADMIN_EMAIL?.trim() || "";
  if (!raw) return false;
  const allowList = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowList.includes(email.trim().toLowerCase());
}

export function normalizePlanTier(tier: string | undefined | null): AccountPlanTier {
  const clean = String(tier ?? "").trim().toLowerCase();
  return clean || "free";
}

export function normalizeApprovalStatus(status: string | undefined | null): AccountApprovalStatus {
  if (status === "pending" || status === "suspended") return status;
  return "approved";
}

export function parsePermissionsJson(raw: string | undefined | null): UserPermissionOverrides {
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const out: UserPermissionOverrides = {};
    if (typeof obj.unlimitedHouseholds === "boolean") out.unlimitedHouseholds = obj.unlimitedHouseholds;
    if (typeof obj.cloudSync === "boolean") out.cloudSync = obj.cloudSync;
    if (typeof obj.sharedMembers === "boolean") out.sharedMembers = obj.sharedMembers;
    if (typeof obj.landlordSplitReports === "boolean") out.landlordSplitReports = obj.landlordSplitReports;
    if (typeof obj.multiYearAnalytics === "boolean") out.multiYearAnalytics = obj.multiYearAnalytics;
    return out;
  } catch {
    return {};
  }
}

/**
 * The database role is authoritative. The SUPERADMIN_EMAIL allow-list only elevates an account
 * whose ownership of that address was proven by email verification; without SMTP nobody can
 * prove it, so the allow-list is ignored (otherwise anyone could register that address).
 */
export function resolveEffectiveRole(
  dbRole: string | undefined | null,
  email: string,
  emailVerified: boolean
): UserRole {
  if (dbRole === "superadmin") return "superadmin";
  if (emailVerified && isEmailConfigured() && isSuperadminEmail(email)) return "superadmin";
  return "user";
}

export async function createUserSession(
  queryable: Pick<Pool, "query"> | Pick<PoolClient, "query">,
  userId: string,
  nowIsoStr = new Date().toISOString()
): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await queryable.query(
    `INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at)
     VALUES ($1, $2, $3, $4)`,
    [hashToken(rawToken), userId, expiresAt, nowIsoStr]
  );
  return rawToken;
}

export async function getAuthenticatedUser(req: NextRequest): Promise<AuthenticatedUser | null> {
  const token = extractBearerToken(req);
  if (!token) return null;

  const pool = await ensureNeonSchema();
  const now = new Date().toISOString();
  const result = await pool.query<{
    id: string;
    email: string;
    displayName: string;
    role: string;
    planTier: string;
    approvalStatus: string;
    emailVerified: boolean;
    permissionsJson: string | null;
    expiresAt: string;
  }>(
    `SELECT u.id, u.email, u.display_name AS "displayName",
            u.role, u.plan_tier AS "planTier", u.approval_status AS "approvalStatus",
            COALESCE(u.email_verified, FALSE) AS "emailVerified",
            u.permissions_json AS "permissionsJson",
            s.expires_at AS "expiresAt"
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > $2`,
    [hashToken(token), now]
  );
  const row = result.rows[0];
  if (!row) return null;

  const approvalStatus = normalizeApprovalStatus(row.approvalStatus);
  if (approvalStatus === "suspended") {
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: resolveEffectiveRole(row.role, row.email, Boolean(row.emailVerified)),
    planTier: normalizePlanTier(row.planTier),
    approvalStatus,
    emailVerified: Boolean(row.emailVerified),
    permissions: parsePermissionsJson(row.permissionsJson),
    expiresAt: row.expiresAt
  };
}

export async function requireSuperadmin(
  req: NextRequest
): Promise<
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; response: NextResponse }
> {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 })
    };
  }
  if (user.role !== "superadmin") {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Forbidden: Superadmin access required." },
        { status: 403 }
      )
    };
  }
  return { ok: true, user };
}
