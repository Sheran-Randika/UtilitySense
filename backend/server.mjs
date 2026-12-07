import fs from "node:fs";
import crypto from "node:crypto";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ROOT_DIR,
  ensureDatabaseAndSchema,
  ensureLocalMysqlRunning,
  getMysqlConfig,
  getMysqlPool
} from "./db.mjs";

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

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function hashToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

async function getAuthenticatedUser(req) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  const pool = getMysqlPool();
  const now = new Date().toISOString();
  const [rows] = await pool.query(
    `SELECT u.id, u.email, u.display_name AS displayName, s.expires_at AS expiresAt
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    [hashToken(token), now]
  );
  return rows[0] ?? null;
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
    const authUser = await getAuthenticatedUser(req);
    const [bundleRows] = authUser
      ? await pool.query(
          "SELECT bundle_key, exported_at, updated_at FROM household_sync_bundles WHERE bundle_key = ?",
          [`user:${authUser.id}`]
        )
      : await pool.query(
          "SELECT bundle_key, exported_at, updated_at FROM household_sync_bundles ORDER BY updated_at DESC LIMIT 1"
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
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    res.status(401).json({ ok: false, error: "Authentication required. Sign in to sync with MySQL." });
    return;
  }

  const { bundle } = req.body ?? {};
  if (!bundle || typeof bundle !== "object" || !bundle.data) {
    res.status(400).json({ ok: false, error: "Invalid ExportBundle payload." });
    return;
  }

  const d = bundle.data;
  const bundleKey = `user:${authUser.id}`;
  const now = new Date().toISOString();
  const pool = getMysqlPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existingBundles] = await conn.query(
      "SELECT payload_json FROM household_sync_bundles WHERE bundle_key = ? FOR UPDATE",
      [bundleKey]
    );
    const householdIdSet = new Set((d.households ?? []).map((h) => h.id).filter(Boolean));
    if (existingBundles.length > 0) {
      try {
        const prevPayload = JSON.parse(existingBundles[0].payload_json);
        for (const prevHh of prevPayload?.data?.households ?? []) {
          if (prevHh?.id) householdIdSet.add(prevHh.id);
        }
      } catch {
        // Ignore malformed legacy payload
      }
    }
    const scopedHouseholdIds = [...householdIdSet];

    if (scopedHouseholdIds.length > 0) {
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
        await conn.query(`DELETE FROM ${tbl} WHERE household_id IN (?)`, [scopedHouseholdIds]);
      }
      await conn.query("DELETE FROM households WHERE id IN (?)", [scopedHouseholdIds]);
    }

    const mappedProfileRows = (d.userProfiles ?? []).map((u) => [
      u.id === "profile_default" ? authUser.id : u.id,
      u.displayName ?? authUser.displayName ?? "Home User",
      u.email ?? authUser.email ?? null,
      u.preferredCurrency ?? "LKR",
      u.preferredLanguage ?? "en",
      u.timezone ?? "Asia/Colombo",
      boolInt(u.onboardingCompleted),
      u.updatedAt ?? now
    ]);
    const profileIds = mappedProfileRows.map((row) => row[0]).filter(Boolean);
    if (profileIds.length > 0) {
      await conn.query("DELETE FROM user_profiles WHERE id IN (?)", [profileIds]);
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
      mappedProfileRows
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
        h.createdAt ?? now,
        h.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
      "household_members",
      ["id", "household_id", "name", "role", "daily_home_hours", "active", "updated_at"],
      (d.householdMembers ?? []).map((m) => [
        m.id,
        m.householdId,
        m.name,
        m.role ?? "adult",
        numOrNull(m.dailyHomeHours),
        boolInt(m.active, 1),
        m.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        b.updatedAt ?? now
      ])
    );

    await batchInsert(
      conn,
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
        lt.updatedAt ?? now
      ])
    );

    await conn.query(
      `INSERT INTO household_sync_bundles (bundle_key, exported_at, payload_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         exported_at = VALUES(exported_at),
         payload_json = VALUES(payload_json),
         updated_at = VALUES(updated_at)`,
      [bundleKey, bundle.exportedAt ?? now, JSON.stringify(bundle), now]
    );

    await conn.commit();
    const counts = await getLiveCounts(conn);
    res.json({ ok: true, syncedAt: now, counts, bundleKey });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "MySQL push failed" });
  } finally {
    conn.release();
  }
});

app.get("/api/sync/pull", async (req, res) => {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: "Authentication required. Please sign in." });
      return;
    }
    const pool = getMysqlPool();
    const bundleKey = `user:${authUser.id}`;
    const [rows] = await pool.query(
      "SELECT payload_json, exported_at, updated_at FROM household_sync_bundles WHERE bundle_key = ?",
      [bundleKey]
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

app.post("/api/auth/register", async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const displayName = String(req.body?.displayName ?? "").trim();
  const password = String(req.body?.password ?? "");
  if (!email || !email.includes("@") || !displayName || password.length < 6) {
    res.status(400).json({
      ok: false,
      error: "Valid email, display name, and password (6+ characters) are required."
    });
    return;
  }

  try {
    const pool = getMysqlPool();
    const now = new Date().toISOString();
    const userId = `usr_${crypto.randomUUID()}`;
    const salt = crypto.randomBytes(16).toString("hex");
    const pwHash = hashPassword(password, salt);

    await pool.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, email, displayName, pwHash, salt, now, now]
    );

    const rawToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await pool.query(
      `INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?)`,
      [hashToken(rawToken), userId, expiresAt, now]
    );

    res.json({
      ok: true,
      token: rawToken,
      user: { id: userId, email, displayName }
    });
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "ER_DUP_ENTRY") {
      res.status(409).json({ ok: false, error: "An account with this email already exists." });
      return;
    }
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Registration failed" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!email || !password) {
    res.status(400).json({ ok: false, error: "Email and password are required." });
    return;
  }

  try {
    const pool = getMysqlPool();
    const [rows] = await pool.query(
      "SELECT id, email, display_name AS displayName, password_hash AS passwordHash, password_salt AS passwordSalt FROM users WHERE email = ?",
      [email]
    );
    const user = rows[0];
    if (!user) {
      res.status(401).json({ ok: false, error: "Invalid email or password." });
      return;
    }

    const expected = Buffer.from(user.passwordHash, "hex");
    const actual = Buffer.from(hashPassword(password, user.passwordSalt), "hex");
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      res.status(401).json({ ok: false, error: "Invalid email or password." });
      return;
    }

    const now = new Date().toISOString();
    const rawToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await pool.query(
      `INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?)`,
      [hashToken(rawToken), user.id, expiresAt, now]
    );

    res.json({
      ok: true,
      token: rawToken,
      user: { id: user.id, email: user.email, displayName: user.displayName }
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Sign in failed" });
  }
});

app.get("/api/auth/me", async (req, res) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: "Not authenticated" });
      return;
    }
    res.json({ ok: true, user: { id: user.id, email: user.email, displayName: user.displayName } });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Session check failed" });
  }
});

app.post("/api/auth/logout", async (req, res) => {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (token) {
    const pool = getMysqlPool();
    await pool.query("DELETE FROM user_sessions WHERE token_hash = ?", [hashToken(token)]);
  }
  res.json({ ok: true });
});

app.post("/api/inquiries", async (req, res) => {
  const { id, name, contact = null, propertyType, topic, message, createdAt } = req.body ?? {};
  if (!name || !message) {
    res.status(400).json({ ok: false, error: "Name and message are required." });
    return;
  }
  try {
    const pool = getMysqlPool();
    const rowId = id || `inq_${Date.now()}`;
    const ts = createdAt || new Date().toISOString();
    await pool.query(
      `INSERT INTO customer_inquiries (id, name, contact, property_type, topic, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE message = VALUES(message), topic = VALUES(topic)`,
      [rowId, String(name), contact, String(propertyType || "General"), String(topic || "General"), String(message), ts]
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

export async function startBackendServer({
  serveDist = process.argv.includes("--serve-dist")
} = {}) {
  if (process.env.AUTO_START_MYSQL !== "false") {
    await ensureLocalMysqlRunning({ detached: true });
  } else {
    await ensureDatabaseAndSchema();
  }

  const distDir = path.join(ROOT_DIR, "dist");
  if (serveDist && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api")) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const port = Number(process.env.API_PORT || 4000);
  return new Promise((resolve) => {
    const server = app.listen(port, "127.0.0.1", () => {
      const cfg = getMysqlConfig();
      const mode = serveDist && fs.existsSync(distDir) ? "Fullstack App + API" : "API";
      console.log(`[Backend ${mode}] http://127.0.0.1:${port} (MySQL ${cfg.host}:${cfg.port}/${cfg.database})`);
      resolve(server);
    });
  });
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  startBackendServer().catch((err) => {
    console.error("[Backend] Startup error:", err);
    process.exit(1);
  });
}
