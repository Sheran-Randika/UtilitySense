import type { PoolClient } from "@neondatabase/serverless";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";
import type { ExportBundle } from "@/types/models";
import { serverError } from "@/lib/security";
import { resolveHouseholdOwnership } from "@/lib/syncOwnership";

export const runtime = "nodejs";

function toBool(v: unknown, fallback = false): boolean {
  if (v === undefined || v === null) return fallback;
  return Boolean(v);
}

function numOrNull(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function numOrZero(v: unknown): number {
  const n = numOrNull(v);
  return n === null ? 0 : n;
}

async function insertBatch(
  client: PoolClient,
  tableName: string,
  columns: string[],
  rows: unknown[][]
) {
  if (rows.length === 0) return;
  const chunkSize = 150;
  for (let start = 0; start < rows.length; start += chunkSize) {
    const chunk = rows.slice(start, start + chunkSize);
    const values: unknown[] = [];
    const tuples = chunk.map((row) => {
      const placeholders = row.map((val) => {
        values.push(val);
        return `$${values.length}`;
      });
      return `(${placeholders.join(", ")})`;
    });
    await client.query(
      `INSERT INTO ${tableName} (${columns.join(", ")}) VALUES ${tuples.join(", ")}`,
      values
    );
  }
}

export async function POST(req: NextRequest) {
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return NextResponse.json(
      { ok: false, error: "Authentication required. Please sign in." },
      { status: 401 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as { bundle?: ExportBundle };
  const bundle = body.bundle;
  if (!bundle || typeof bundle !== "object" || !bundle.data) {
    return NextResponse.json({ ok: false, error: "Invalid ExportBundle payload." }, { status: 400 });
  }

  const rawData = bundle.data;
  const bundleKey = `user:${authUser.id}`;
  const now = new Date().toISOString();
  const pool = await ensureNeonSchema();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existingRes = await client.query<{ payload_json: string }>(
      "SELECT payload_json FROM household_sync_bundles WHERE bundle_key = $1 FOR UPDATE",
      [bundleKey]
    );
    // Households this account synced before (server-stored, keyed to this user).
    const previousIds = new Set<string>();
    if (existingRes.rows.length > 0) {
      try {
        const prev = JSON.parse(existingRes.rows[0].payload_json) as ExportBundle;
        for (const h of prev?.data?.households ?? []) {
          if (h?.id) previousIds.add(String(h.id));
        }
      } catch {
        // Ignore invalid legacy bundle JSON
      }
    }
    const incomingIds = new Set(
      (rawData.households ?? []).map((h) => String(h?.id ?? "")).filter(Boolean)
    );

    // Ownership check: a household row may only be replaced by the account that owns it.
    // Rows written before ownership was recorded are accepted only if they were in this
    // account's own previous backup.
    const candidateIds = [...new Set([...incomingIds, ...previousIds])];
    const ownedIds = new Set<string>();
    if (candidateIds.length > 0) {
      const ownerRes = await client.query<{ id: string; owner_user_id: string | null }>(
        "SELECT id, owner_user_id FROM households WHERE id = ANY($1) FOR UPDATE",
        [candidateIds]
      );
      const decision = resolveHouseholdOwnership({
        userId: authUser.id,
        incomingIds,
        previousIds,
        existingOwner: new Map(ownerRes.rows.map((r) => [r.id, r.owner_user_id])),
      });
      if (decision.foreignIncomingIds.length > 0) {
        await client.query("ROLLBACK");
        console.warn(`[api] sync/push: user ${authUser.id} sent a household owned by another account`);
        return NextResponse.json(
          { ok: false, error: "This backup contains a household that belongs to another account." },
          { status: 403 }
        );
      }
      for (const id of decision.ownedIds) ownedIds.add(id);
    }

    // Only this account's households (and their child records) are written to the shared tables.
    const keep = <T,>(rows: T[] | undefined): T[] =>
      (rows ?? []).filter((r) => ownedIds.has(String((r as { householdId?: string })?.householdId ?? "")));
    const d = {
      ...rawData,
      households: (rawData.households ?? []).filter((h) => ownedIds.has(String(h?.id ?? ""))),
      householdMembers: keep(rawData.householdMembers),
      rooms: keep(rawData.rooms),
      utilityAccounts: keep(rawData.utilityAccounts),
      meters: keep(rawData.meters),
      meterReadings: keep(rawData.meterReadings),
      bills: keep(rawData.bills),
      payments: keep(rawData.payments),
      appliances: keep(rawData.appliances),
      waterActivities: keep(rawData.waterActivities),
      budgets: keep(rawData.budgets),
      consumptionEvents: keep(rawData.consumptionEvents),
      leakTests: keep(rawData.leakTests),
    } as ExportBundle["data"];

    const scopedIds = [...ownedIds];
    if (scopedIds.length > 0) {
      const childTables = [
        "leak_tests",
        "consumption_events",
        "budgets",
        "water_activities",
        "appliances",
        "payments",
        "bills",
        "meter_readings",
        "meters",
        "utility_accounts",
        "rooms",
        "household_members"
      ];
      for (const tbl of childTables) {
        await client.query(`DELETE FROM ${tbl} WHERE household_id = ANY($1)`, [scopedIds]);
      }
      await client.query("DELETE FROM households WHERE id = ANY($1)", [scopedIds]);
    }

    // A user has exactly one profile row, always keyed by their own account id.
    const firstProfile = (d.userProfiles ?? [])[0];
    const mappedProfileRows = firstProfile
      ? [[
          authUser.id,
          firstProfile.displayName ?? authUser.displayName ?? "Home User",
          authUser.email,
          firstProfile.preferredCurrency ?? "LKR",
          firstProfile.preferredLanguage ?? "en",
          firstProfile.timezone ?? "Asia/Colombo",
          toBool(firstProfile.onboardingCompleted),
          firstProfile.updatedAt ?? now
        ]]
      : [];
    await client.query("DELETE FROM user_profiles WHERE id = $1", [authUser.id]);

    await insertBatch(
      client,
      "user_profiles",
      [
        "id",
        "display_name",
        "email",
        "preferred_currency",
        "preferred_language",
        "timezone",
        "onboarding_completed",
        "updated_at"
      ],
      mappedProfileRows
    );

    await insertBatch(
      client,
      "households",
      [
        "id",
        "name",
        "country_code",
        "currency",
        "currency_symbol",
        "timezone",
        "house_type",
        "room_count",
        "occupants_count",
        "billing_cycle_start_day",
        "owner_user_id",
        "created_at",
        "updated_at"
      ],
      (d.households ?? []).map((h) => [
        h.id,
        h.name,
        h.countryCode ?? "LK",
        h.currency ?? "LKR",
        h.currencySymbol ?? "Rs.",
        h.timezone ?? "Asia/Colombo",
        h.houseType ?? "house",
        numOrZero(h.roomCount || 1),
        numOrZero(h.occupantsCount || 1),
        numOrZero(h.billingCycleStartDay || 1),
        authUser.id,
        h.createdAt ?? now,
        h.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "household_members",
      ["id", "household_id", "name", "role", "daily_home_hours", "active", "updated_at"],
      (d.householdMembers ?? []).map((m) => [
        m.id,
        m.householdId,
        m.name,
        m.role ?? "adult",
        numOrNull(m.dailyHomeHours),
        toBool(m.active, true),
        m.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "rooms",
      ["id", "household_id", "name", "category", "floor", "area_sq_ft", "updated_at"],
      (d.rooms ?? []).map((r) => [
        r.id,
        r.householdId,
        r.name,
        r.category ?? "custom",
        r.floor ?? null,
        numOrNull(r.areaSqFt),
        r.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "utility_accounts",
      [
        "id",
        "household_id",
        "utility_type",
        "provider_id",
        "provider_name",
        "account_number",
        "account_label",
        "tariff_category",
        "tariff_plan_id",
        "billing_cycle_start_day",
        "has_sewerage_connection",
        "is_active",
        "updated_at"
      ],
      (d.utilityAccounts ?? []).map((a) => [
        a.id,
        a.householdId,
        a.utilityType,
        a.providerId,
        a.providerName,
        a.accountNumber ?? null,
        a.accountLabel,
        a.tariffCategory ?? "Domestic",
        a.tariffPlanId ?? null,
        numOrZero(a.billingCycleStartDay || 1),
        toBool(a.hasSewerageConnection),
        toBool(a.isActive, true),
        a.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "meters",
      [
        "id",
        "household_id",
        "utility_account_id",
        "utility_type",
        "meter_number",
        "label",
        "unit",
        "initial_reading",
        "current_reading",
        "installed_at",
        "is_active",
        "updated_at"
      ],
      (d.meters ?? []).map((m) => [
        m.id,
        m.householdId,
        m.utilityAccountId,
        m.utilityType,
        m.meterNumber,
        m.label,
        m.unit,
        numOrZero(m.initialReading),
        numOrZero(m.currentReading),
        m.installedAt ?? now.slice(0, 10),
        toBool(m.isActive, true),
        m.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "meter_readings",
      [
        "id",
        "household_id",
        "meter_id",
        "utility_type",
        "reading_datetime",
        "value",
        "unit",
        "source",
        "notes",
        "updated_at"
      ],
      (d.meterReadings ?? []).map((mr) => [
        mr.id,
        mr.householdId,
        mr.meterId,
        mr.utilityType,
        mr.readingDateTime,
        numOrZero(mr.value),
        mr.unit,
        mr.source ?? "manual",
        mr.notes ?? null,
        mr.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "bills",
      [
        "id",
        "household_id",
        "utility_account_id",
        "utility_type",
        "provider_name",
        "tariff_category",
        "origin",
        "billing_start_date",
        "billing_end_date",
        "billing_days",
        "previous_reading",
        "current_reading",
        "consumed_units",
        "energy_or_usage_charge",
        "fixed_or_service_charge",
        "sewerage_charge",
        "taxes_and_levies",
        "previous_outstanding_balance",
        "additional_charges",
        "adjustments_and_discounts",
        "current_period_total",
        "total_payable",
        "issue_date",
        "due_date",
        "payment_status",
        "paid_amount",
        "last_payment_date",
        "payment_reference",
        "updated_at"
      ],
      (d.bills ?? []).map((b) => [
        b.id,
        b.householdId,
        b.utilityAccountId,
        b.utilityType,
        b.providerName,
        b.tariffCategory ?? "Domestic",
        b.origin ?? "official_bill",
        b.billingStartDate,
        b.billingEndDate,
        numOrZero(b.billingDays || 30),
        numOrNull(b.previousReading),
        numOrNull(b.currentReading),
        numOrZero(b.consumedUnits),
        numOrZero(b.energyOrUsageCharge),
        numOrZero(b.fixedOrServiceCharge),
        numOrZero(b.sewerageCharge),
        numOrZero(b.taxesAndLevies),
        numOrZero(b.previousOutstandingBalance),
        numOrZero(b.additionalCharges),
        numOrZero(b.adjustmentsAndDiscounts),
        numOrZero(b.currentPeriodTotal),
        numOrZero(b.totalPayable),
        b.issueDate,
        b.dueDate,
        b.paymentStatus ?? "unpaid",
        numOrZero(b.paidAmount),
        b.lastPaymentDate ?? null,
        b.paymentReference ?? null,
        b.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "payments",
      [
        "id",
        "household_id",
        "bill_id",
        "utility_type",
        "amount",
        "payment_date",
        "method",
        "reference_number",
        "notes",
        "updated_at"
      ],
      (d.payments ?? []).map((p) => [
        p.id,
        p.householdId,
        p.billId,
        p.utilityType,
        numOrZero(p.amount),
        p.paymentDate,
        p.method ?? "online_banking",
        p.referenceNumber ?? null,
        p.notes ?? null,
        p.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "appliances",
      [
        "id",
        "household_id",
        "room_id",
        "name",
        "category",
        "quantity",
        "calculation_mode",
        "rated_watts",
        "standby_watts",
        "daily_operating_hours",
        "operating_days_per_week",
        "duty_cycle",
        "is_active",
        "updated_at"
      ],
      (d.appliances ?? []).map((a) => [
        a.id,
        a.householdId,
        a.roomId ?? null,
        a.name,
        a.category,
        numOrZero(a.quantity || 1),
        a.calculationMode ?? "rated_hours",
        numOrZero(a.ratedWatts),
        numOrZero(a.standbyWatts),
        numOrZero(a.schedule?.dailyOperatingHours),
        numOrZero(a.schedule?.operatingDaysPerWeek ?? 7),
        numOrZero(a.schedule?.dutyCycle ?? 1),
        toBool(a.isActive, true),
        a.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "water_activities",
      [
        "id",
        "household_id",
        "room_id",
        "name",
        "category",
        "calculation_mode",
        "frequency_scope",
        "applicable_quantity",
        "flow_rate_lpm",
        "minutes_per_use",
        "uses_per_day",
        "litres_per_use",
        "is_active",
        "updated_at"
      ],
      (d.waterActivities ?? []).map((w) => [
        w.id,
        w.householdId,
        w.roomId ?? null,
        w.name,
        w.category,
        w.calculationMode ?? "flow_based",
        w.frequencyScope ?? "per_quantity",
        numOrZero(w.applicableQuantity ?? 1),
        numOrZero(w.flowRateLpm),
        numOrZero(w.minutesPerUse),
        numOrZero(w.usesPerDay),
        numOrZero(w.litresPerUse),
        toBool(w.isActive, true),
        w.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "budgets",
      [
        "id",
        "household_id",
        "month_key",
        "electricity_cost_budget",
        "water_cost_budget",
        "combined_cost_budget",
        "monthly_savings_target",
        "is_recurring_default",
        "updated_at"
      ],
      (d.budgets ?? []).map((b) => [
        b.id,
        b.householdId,
        b.monthKey ?? "default",
        numOrNull(b.electricityCostBudget),
        numOrNull(b.waterCostBudget),
        numOrNull(b.combinedCostBudget),
        numOrNull(b.monthlySavingsTarget),
        toBool(b.isRecurringDefault, true),
        b.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "consumption_events",
      ["id", "household_id", "utility_type", "event_type", "title", "start_date", "end_date", "notes", "updated_at"],
      (d.consumptionEvents ?? []).map((ev) => [
        ev.id,
        ev.householdId,
        ev.utilityType ?? "both",
        ev.eventType ?? "custom",
        ev.title,
        ev.startDate,
        ev.endDate ?? null,
        ev.notes ?? null,
        ev.updatedAt ?? now
      ])
    );

    await insertBatch(
      client,
      "leak_tests",
      [
        "id",
        "household_id",
        "meter_id",
        "start_datetime",
        "end_datetime",
        "start_reading",
        "end_reading",
        "duration_minutes",
        "loss_litres_per_hour",
        "suspected_leak",
        "updated_at"
      ],
      (d.leakTests ?? []).map((lt) => [
        lt.id,
        lt.householdId,
        lt.meterId,
        lt.startDateTime,
        lt.endDateTime,
        numOrZero(lt.startReadingM3),
        numOrZero(lt.endReadingM3),
        Math.round(numOrZero(lt.durationHours) * 60),
        numOrZero(lt.litresPerHour),
        lt.status === "suspected_leak",
        lt.updatedAt ?? now
      ])
    );

    await client.query(
      `INSERT INTO household_sync_bundles (bundle_key, exported_at, payload_json, updated_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (bundle_key) DO UPDATE SET
         exported_at = EXCLUDED.exported_at,
         payload_json = EXCLUDED.payload_json,
         updated_at = EXCLUDED.updated_at`,
      [bundleKey, bundle.exportedAt ?? now, JSON.stringify(bundle), now]
    );

    await client.query("COMMIT");
    return NextResponse.json({ ok: true, syncedAt: now });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    return serverError("sync/push", err, "Cloud backup failed. Please try again.");
  } finally {
    client.release();
  }
}
