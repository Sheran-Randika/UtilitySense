import { NextRequest, NextResponse } from "next/server";
import { parsePermissionsJson, requireSuperadmin } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authCheck = await requireSuperadmin(req);
  if (!authCheck.ok) return authCheck.response;

  try {
    const pool = await ensureNeonSchema();
    const now = new Date();
    const nowIso = now.toISOString();
    const d7Iso = new Date(now.getTime() - 7 * 86400_000).toISOString();
    const d30Iso = new Date(now.getTime() - 30 * 86400_000).toISOString();

    const [metricsRes, telemetryRes, usersRes, upgradeRes, inquiryRes, packagesRes, sharesRes] =
      await Promise.all([
        pool.query<{
          totalUsers: number;
          activeSessions: number;
          newUsersLast7d: number;
          newUsersLast30d: number;
          superadminCount: number;
          freeUsers: number;
          proUsers: number;
          familyProUsers: number;
          paidCustomers: number;
          suspendedUsers: number;
          pendingAccounts: number;
          unverifiedUsers: number;
          pendingUpgradeRequests: number;
          openInquiries: number;
          activeSharesCount: number;
        }>(
          `SELECT
             (SELECT COUNT(*)::int FROM users) AS "totalUsers",
             (SELECT COUNT(*)::int FROM user_sessions WHERE expires_at > $1) AS "activeSessions",
             (SELECT COUNT(*)::int FROM users WHERE created_at >= $2) AS "newUsersLast7d",
             (SELECT COUNT(*)::int FROM users WHERE created_at >= $3) AS "newUsersLast30d",
             (SELECT COUNT(*)::int FROM users WHERE role = 'superadmin') AS "superadminCount",
             (SELECT COUNT(*)::int FROM users WHERE plan_tier = 'free' AND approval_status = 'approved') AS "freeUsers",
             (SELECT COUNT(*)::int FROM users WHERE plan_tier = 'pro' AND approval_status = 'approved') AS "proUsers",
             (SELECT COUNT(*)::int FROM users WHERE plan_tier = 'family_pro' AND approval_status = 'approved') AS "familyProUsers",
             (SELECT COUNT(*)::int FROM users WHERE plan_tier <> 'free' AND approval_status = 'approved') AS "paidCustomers",
             (SELECT COUNT(*)::int FROM users WHERE approval_status = 'suspended') AS "suspendedUsers",
             (SELECT COUNT(*)::int FROM users WHERE approval_status = 'pending') AS "pendingAccounts",
             (SELECT COUNT(*)::int FROM users WHERE COALESCE(email_verified, FALSE) = FALSE) AS "unverifiedUsers",
             (SELECT COUNT(*)::int FROM plan_upgrade_requests WHERE status = 'pending') AS "pendingUpgradeRequests",
             (SELECT COUNT(*)::int FROM customer_inquiries WHERE COALESCE(status, 'new') IN ('new', 'in_review')) AS "openInquiries",
             (SELECT COUNT(*)::int FROM household_shares WHERE status = 'active') AS "activeSharesCount"`,
          [nowIso, d7Iso, d30Iso]
        ),
        pool.query<Record<string, number>>(
          `SELECT
             (SELECT COUNT(*)::int FROM household_sync_bundles) AS "syncBundles",
             (SELECT COUNT(*)::int FROM households) AS households,
             (SELECT COUNT(*)::int FROM bills) AS bills,
             (SELECT COUNT(*)::int FROM payments) AS payments,
             (SELECT COUNT(*)::int FROM appliances) AS appliances,
             (SELECT COUNT(*)::int FROM water_activities) AS "waterActivities",
             (SELECT COUNT(*)::int FROM meter_readings) AS "meterReadings",
             (SELECT COUNT(*)::int FROM budgets) AS budgets,
             (SELECT COUNT(*)::int FROM consumption_events) AS "consumptionEvents",
             (SELECT COUNT(*)::int FROM leak_tests) AS "leakTests"`
        ),
        pool.query<{
          id: string;
          email: string;
          displayName: string;
          role: string;
          planTier: string;
          approvalStatus: string;
          emailVerified: boolean;
          emailVerifiedAt: string | null;
          permissionsJson: string | null;
          lastLoginAt: string | null;
          createdAt: string;
          updatedAt: string;
          activeSessionCount: number;
          lastSyncedAt: string | null;
          pendingRequestCount: number;
        }>(
          `SELECT
             u.id,
             u.email,
             u.display_name AS "displayName",
             u.role,
             u.plan_tier AS "planTier",
             u.approval_status AS "approvalStatus",
             COALESCE(u.email_verified, FALSE) AS "emailVerified",
             u.email_verified_at AS "emailVerifiedAt",
             u.permissions_json AS "permissionsJson",
             u.last_login_at AS "lastLoginAt",
             u.created_at AS "createdAt",
             u.updated_at AS "updatedAt",
             (SELECT COUNT(*)::int FROM user_sessions s WHERE s.user_id = u.id AND s.expires_at > $1) AS "activeSessionCount",
             (SELECT b.updated_at FROM household_sync_bundles b WHERE b.bundle_key = ('user:' || u.id) LIMIT 1) AS "lastSyncedAt",
             (SELECT COUNT(*)::int FROM plan_upgrade_requests r WHERE r.user_id = u.id AND r.status = 'pending') AS "pendingRequestCount"
           FROM users u
           ORDER BY u.created_at DESC
           LIMIT 200`,
          [nowIso]
        ),
        pool.query(
          `SELECT
             r.id,
             r.user_id AS "userId",
             u.email AS "userEmail",
             u.display_name AS "userName",
             u.plan_tier AS "currentTier",
             r.requested_tier AS "requestedTier",
             r.billing_cycle AS "billingCycle",
             r.payment_reference AS "paymentReference",
             r.notes,
             r.status,
             r.admin_notes AS "adminNotes",
             r.reviewed_by AS "reviewedBy",
             r.reviewed_at AS "reviewedAt",
             r.created_at AS "createdAt",
             r.updated_at AS "updatedAt"
           FROM plan_upgrade_requests r
           LEFT JOIN users u ON u.id = r.user_id
           ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC
           LIMIT 100`
        ),
        pool.query(
          `SELECT
             id,
             name,
             contact,
             property_type AS "propertyType",
             topic,
             message,
             COALESCE(status, 'new') AS status,
             admin_notes AS "adminNotes",
             reviewed_by AS "reviewedBy",
             reviewed_at AS "reviewedAt",
             updated_at AS "updatedAt",
             created_at AS "createdAt"
           FROM customer_inquiries
           ORDER BY CASE WHEN COALESCE(status, 'new') IN ('new', 'in_review') THEN 0 ELSE 1 END, created_at DESC
           LIMIT 100`
        ),
        pool.query<{
          tier: string;
          name: string;
          tagline: string;
          monthlyPriceLkr: string | number;
          annualPriceLkr: string | number;
          monthlyPriceUsd: string | number;
          annualPriceUsd: string | number;
          maxRealHouseholds: number;
          maxSharedMembers: number;
          featuresJson: string;
          highlighted: boolean;
          isActive: boolean;
          sortOrder: number;
          updatedAt: string;
        }>(
          `SELECT tier, name, tagline,
                  monthly_price_lkr AS "monthlyPriceLkr",
                  annual_price_lkr AS "annualPriceLkr",
                  monthly_price_usd AS "monthlyPriceUsd",
                  annual_price_usd AS "annualPriceUsd",
                  max_real_households AS "maxRealHouseholds",
                  max_shared_members AS "maxSharedMembers",
                  features_json AS "featuresJson",
                  highlighted,
                  is_active AS "isActive",
                  sort_order AS "sortOrder",
                  updated_at AS "updatedAt"
           FROM package_plans
           ORDER BY sort_order ASC, monthly_price_lkr ASC`
        ),
        pool.query(
          `SELECT s.id,
                  s.owner_user_id AS "ownerUserId",
                  u.email AS "ownerEmail",
                  u.display_name AS "ownerName",
                  s.shared_with_email AS "sharedWithEmail",
                  s.household_name AS "householdName",
                  s.access_level AS "accessLevel",
                  s.status,
                  s.can_edit_bills AS "canEditBills",
                  s.can_manage_appliances AS "canManageAppliances",
                  s.can_export_reports AS "canExportReports",
                  s.granted_by AS "grantedBy",
                  s.created_at AS "createdAt",
                  s.updated_at AS "updatedAt"
           FROM household_shares s
           LEFT JOIN users u ON u.id = s.owner_user_id
           ORDER BY s.created_at DESC
           LIMIT 100`
        )
      ]);

    const packages = packagesRes.rows.map((r) => {
      let features: string[] = [];
      try {
        features = JSON.parse(r.featuresJson) as string[];
      } catch {
        features = [];
      }
      return {
        tier: r.tier,
        name: r.name,
        tagline: r.tagline,
        monthlyPriceLkr: Number(r.monthlyPriceLkr),
        annualPriceLkr: Number(r.annualPriceLkr),
        monthlyPriceUsd: Number(r.monthlyPriceUsd),
        annualPriceUsd: Number(r.annualPriceUsd),
        maxRealHouseholds: r.maxRealHouseholds < 0 ? null : Number(r.maxRealHouseholds),
        maxSharedMembers: Number(r.maxSharedMembers),
        features: Array.isArray(features) ? features : [],
        highlighted: Boolean(r.highlighted),
        isActive: Boolean(r.isActive),
        sortOrder: Number(r.sortOrder),
        updatedAt: r.updatedAt
      };
    });

    const priceByTier = new Map(packages.map((p) => [p.tier, p]));
    const users = usersRes.rows.map((u) => ({
      ...u,
      permissions: parsePermissionsJson(u.permissionsJson)
    }));

    let estimatedMrrLkr = 0;
    let estimatedMrrUsd = 0;
    for (const u of users) {
      if (u.approvalStatus === "approved" && u.planTier !== "free") {
        const pkg = priceByTier.get(u.planTier);
        estimatedMrrLkr += pkg?.monthlyPriceLkr ?? 0;
        estimatedMrrUsd += pkg?.monthlyPriceUsd ?? 0;
      }
    }

    return NextResponse.json({
      ok: true,
      generatedAt: nowIso,
      metrics: {
        ...metricsRes.rows[0],
        estimatedMrrLkr: Math.round(estimatedMrrLkr),
        estimatedMrrUsd: Number(estimatedMrrUsd.toFixed(2))
      },
      appTelemetry: telemetryRes.rows[0] ?? {},
      users,
      upgradeRequests: upgradeRes.rows,
      inquiries: inquiryRes.rows,
      packages,
      shares: sharesRes.rows
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load admin overview" },
      { status: 500 }
    );
  }
}
