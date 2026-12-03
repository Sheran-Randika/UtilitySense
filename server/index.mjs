import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDatabaseAndSchema, getMysqlConfig, getMysqlPool } from "./mysqlClient.mjs";
import { ensureLocalMysqlRunning } from "./start-mysql.mjs";

const app = express();
app.use(express.json({ limit: "25mb" }));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

const SYNCED_TABLES = [
  "user_profiles",
  "households",
  "household_members",
  "rooms",
  "utility_accounts",
  "meters",
  "meter_readings",
  "bills",
  "payments",
  "appliances",
  "water_activities",
  "budgets",
  "consumption_events",
  "leak_tests"
];

function boolInt(v, fallback = 0) {
  if (v === undefined || v === null) return fallback;
  return v ? 1 : 0;
}

function numOrNull(v) {
  return v === undefined || v === null || !Number.isFinite(Number(v)) ? null : Number(v);
}

function numOrZero(v) {
  return v === undefined || v === null || !Number.isFinite(Number(v)) ? 0 : Number(v);
}

async function batchInsert(conn, tableName, columns, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const colList = columns.join(", ");
  await conn.query(`INSERT INTO ${tableName} (${colList}) VALUES ?`, [rows]);
}

async function getLiveCounts(connOrPool) {
  const tables = [
    "households",
    "bills",
    "appliances",
    "water_activities",
    "meter_readings",
    "payments",
    "budgets",
    "consumption_events",
    "leak_tests",
    "customer_inquiries"
  ];
  const counts = {};
  for (const tbl of tables) {
    const [r] = await connOrPool.query(`SELECT COUNT(*) AS cnt FROM ${tbl}`);
    counts[tbl] = Number(r[0]?.cnt ?? 0);
  }
  return counts;
}

app.get("/api/health", async (_req, res) => {
  try {
    const pool = getMysqlPool();
    const cfg = getMysqlConfig();
    const [ver] = await pool.query("SELECT VERSION() AS version");
    const counts = await getLiveCounts(pool);
    res.json({
      ok: true,
      engine: "mysql",
      version: ver[0]?.version ?? "unknown",
      host: cfg.host,
      port: cfg.port,
      database: cfg.database,
      counts
    });
  } catch (err) {
    res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : "MySQL connection unavailable"
    });
  }
});

app.get("/api/summary", async (_req, res) => {
  try {
    const pool = getMysqlPool();
    const counts = await getLiveCounts(pool);
    const [bundleRows] = await pool.query(
      "SELECT bundle_key, exported_at, updated_at FROM household_sync_bundles WHERE bundle_key = 'primary'"
    );
    res.json({
      ok: true,
      counts,
      lastSnapshot: bundleRows[0] ?? null
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Failed to inspect summary" });
  }
});

app.post("/api/sync/push", async (req, res) => {
  const { deviceId = null, bundle } = req.body ?? {};
  if (!bundle || typeof bundle !== "object" || !bundle.data) {
    res.status(400).json({ ok: false, error: "Invalid ExportBundle payload." });
    return;
  }

  const d = bundle.data;
  const now = new Date().toISOString();
  const pool = getMysqlPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    for (const tbl of SYNCED_TABLES) {
      await conn.query(`DELETE FROM ${tbl}`);
    }

    await batchInsert(
      conn,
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
      (d.userProfiles ?? []).map((u) => [
        u.id,
        u.displayName ?? "Home User",
        u.email ?? null,
        u.preferredCurrency ?? "LKR",
        u.preferredLanguage ?? "en",
        u.timezone ?? "Asia/Colombo",
        boolInt(u.onboardingCompleted),
        u.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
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
        boolInt(h.isDemo),
        h.createdAt ?? now,
        h.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
      "household_members",
      ["id", "household_id", "name", "role", "daily_home_hours", "active", "is_demo", "updated_at"],
      (d.householdMembers ?? []).map((m) => [
        m.id,
        m.householdId,
        m.name,
        m.role ?? "adult",
        numOrNull(m.dailyHomeHours),
        boolInt(m.active, 1),
        boolInt(m.isDemo),
        m.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
      "rooms",
      ["id", "household_id", "name", "category", "floor", "area_sq_ft", "is_demo", "updated_at"],
      (d.rooms ?? []).map((r) => [
        r.id,
        r.householdId,
        r.name,
        r.category ?? "custom",
        r.floor ?? null,
        numOrNull(r.areaSqFt),
        boolInt(r.isDemo),
        r.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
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
        boolInt(a.hasSewerageConnection),
        boolInt(a.isActive, 1),
        boolInt(a.isDemo),
        a.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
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
        boolInt(m.isActive, 1),
        boolInt(m.isDemo),
        m.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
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
        boolInt(mr.isDemo),
        mr.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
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
        boolInt(b.isDemo),
        b.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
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
        boolInt(p.isDemo),
        p.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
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
        boolInt(a.isActive, 1),
        boolInt(a.isDemo),
        a.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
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
        boolInt(w.isActive, 1),
        boolInt(w.isDemo),
        w.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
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
        boolInt(b.isRecurringDefault, 1),
        boolInt(b.isDemo),
        b.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
      "consumption_events",
      ["id", "household_id", "utility_type", "event_type", "title", "start_date", "end_date", "notes", "is_demo", "updated_at"],
      (d.consumptionEvents ?? []).map((ev) => [
        ev.id,
        ev.householdId,
        ev.utilityType ?? "both",
        ev.eventType ?? "custom",
        ev.title,
        ev.startDate,
        ev.endDate ?? null,
        ev.notes ?? null,
        boolInt(ev.isDemo),
        ev.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        "is_demo",
        "updated_at"
      ],
      (d.leakTests ?? []).map((lt) => [
        lt.id,
        lt.householdId,
        lt.meterId,
        lt.startDateTime,
        lt.endDateTime,
        numOrZero(lt.startReading),
        numOrZero(lt.endReading),
        numOrZero(lt.durationMinutes),
        numOrZero(lt.lossLitresPerHour),
        boolInt(lt.suspectedLeak),
        boolInt(lt.isDemo),
        lt.updatedAt ?? now
      ])
    );

    await conn.query(
      `INSERT INTO household_sync_bundles (bundle_key, device_id, exported_at, payload_json, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         device_id = VALUES(device_id),
         exported_at = VALUES(exported_at),
         payload_json = VALUES(payload_json),
         updated_at = VALUES(updated_at)`,
      ["primary", deviceId, bundle.exportedAt ?? now, JSON.stringify(bundle), now]
    );

    await conn.commit();
    const counts = await getLiveCounts(conn);
    res.json({ ok: true, syncedAt: now, counts });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "MySQL push failed" });
  } finally {
    conn.release();
  }
});

app.get("/api/sync/pull", async (_req, res) => {
  try {
    const pool = getMysqlPool();
    const [rows] = await pool.query(
      "SELECT payload_json, exported_at, updated_at FROM household_sync_bundles WHERE bundle_key = 'primary'"
    );
    if (!rows.length) {
      res.json({ ok: true, bundle: null });
      return;
    }
    const bundle = JSON.parse(rows[0].payload_json);
    res.json({ ok: true, bundle, updatedAt: rows[0].updated_at });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "MySQL pull failed" });
  }
});

app.post("/api/inquiries", async (req, res) => {
  const { id, deviceId = null, name, contact = null, propertyType, topic, message, createdAt } = req.body ?? {};
  if (!name || !message) {
    res.status(400).json({ ok: false, error: "Name and message are required." });
    return;
  }
  try {
    const pool = getMysqlPool();
    const rowId = id || `inq_${Date.now()}`;
    const ts = createdAt || new Date().toISOString();
    await pool.query(
      `INSERT INTO customer_inquiries (id, device_id, name, contact, property_type, topic, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE message = VALUES(message), topic = VALUES(topic)`,
      [rowId, deviceId, String(name), contact, String(propertyType || "General"), String(topic || "General"), String(message), ts]
    );
    res.json({ ok: true, id: rowId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Failed to save inquiry" });
  }
});

app.get("/api/inquiries", async (_req, res) => {
  try {
    const pool = getMysqlPool();
    const [rows] = await pool.query("SELECT * FROM customer_inquiries ORDER BY created_at DESC LIMIT 50");
    res.json({ ok: true, inquiries: rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Failed to list inquiries" });
  }
});

app.put("/api/preferences/:deviceId", async (req, res) => {
  const { deviceId } = req.params;
  const { personalFocus = "balanced", dismissedInsightIds = [], activeHouseholdId = null } = req.body ?? {};
  try {
    const pool = getMysqlPool();
    const now = new Date().toISOString();
    await pool.query(
      `INSERT INTO anonymous_preferences (device_id, personal_focus, dismissed_insight_ids, active_household_id, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         personal_focus = VALUES(personal_focus),
         dismissed_insight_ids = VALUES(dismissed_insight_ids),
         active_household_id = VALUES(active_household_id),
         updated_at = VALUES(updated_at)`,
      [deviceId, personalFocus, JSON.stringify(dismissedInsightIds), activeHouseholdId, now]
    );
    res.json({ ok: true, updatedAt: now });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Failed to save preferences" });
  }
});

export async function startApiServer() {
  if (process.env.AUTO_START_MYSQL !== "false") {
    await ensureLocalMysqlRunning({ detached: true });
  } else {
    await ensureDatabaseAndSchema();
  }
  const port = Number(process.env.API_PORT || 4000);
  return new Promise((resolve) => {
    const server = app.listen(port, "127.0.0.1", () => {
      const cfg = getMysqlConfig();
      console.log(`[UtilitySense API] http://127.0.0.1:${port} connected to MySQL ${cfg.host}:${cfg.port}/${cfg.database}`);
      resolve(server);
    });
  });
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  startApiServer().catch((err) => {
    console.error("[UtilitySense API] Startup error:", err);
    process.exit(1);
  });
}
