import { Pool, neonConfig, type PoolClient } from "@neondatabase/serverless";

if (typeof WebSocket !== "undefined" && !neonConfig.webSocketConstructor) {
  neonConfig.webSocketConstructor = WebSocket;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS user_profiles (
    id VARCHAR(120) PRIMARY KEY,
    display_name VARCHAR(200) NOT NULL,
    email VARCHAR(255) NULL,
    preferred_currency VARCHAR(10) NOT NULL DEFAULT 'LKR',
    preferred_language VARCHAR(10) NOT NULL DEFAULT 'en',
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Colombo',
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS households (
    id VARCHAR(120) PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    country_code VARCHAR(10) NOT NULL DEFAULT 'LK',
    currency VARCHAR(10) NOT NULL DEFAULT 'LKR',
    currency_symbol VARCHAR(10) NOT NULL DEFAULT 'Rs.',
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Colombo',
    house_type VARCHAR(32) NOT NULL DEFAULT 'house',
    room_count INTEGER NOT NULL DEFAULT 1,
    occupants_count INTEGER NOT NULL DEFAULT 1,
    billing_cycle_start_day INTEGER NOT NULL DEFAULT 1,
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS household_members (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    name VARCHAR(160) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'adult',
    daily_home_hours NUMERIC(5,2) NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_members_hh ON household_members (household_id)`,
  `CREATE TABLE IF NOT EXISTS rooms (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    name VARCHAR(160) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'custom',
    floor VARCHAR(64) NULL,
    area_sq_ft NUMERIC(10,2) NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_rooms_hh ON rooms (household_id)`,
  `CREATE TABLE IF NOT EXISTS utility_accounts (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    utility_type VARCHAR(20) NOT NULL,
    provider_id VARCHAR(120) NOT NULL,
    provider_name VARCHAR(200) NOT NULL,
    account_number VARCHAR(100) NULL,
    account_label VARCHAR(160) NOT NULL,
    tariff_category VARCHAR(64) NOT NULL,
    tariff_plan_id VARCHAR(120) NULL,
    billing_cycle_start_day INTEGER NOT NULL DEFAULT 1,
    has_sewerage_connection BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_accounts_hh ON utility_accounts (household_id)`,
  `CREATE TABLE IF NOT EXISTS meters (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    utility_account_id VARCHAR(120) NOT NULL,
    utility_type VARCHAR(20) NOT NULL,
    meter_number VARCHAR(100) NOT NULL,
    label VARCHAR(160) NOT NULL,
    unit VARCHAR(16) NOT NULL,
    initial_reading NUMERIC(14,3) NOT NULL DEFAULT 0,
    current_reading NUMERIC(14,3) NOT NULL DEFAULT 0,
    installed_at VARCHAR(40) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_meters_hh ON meters (household_id)`,
  `CREATE TABLE IF NOT EXISTS meter_readings (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    meter_id VARCHAR(120) NOT NULL,
    utility_type VARCHAR(20) NOT NULL,
    reading_datetime VARCHAR(40) NOT NULL,
    value NUMERIC(14,3) NOT NULL,
    unit VARCHAR(16) NOT NULL,
    source VARCHAR(48) NOT NULL DEFAULT 'manual',
    notes TEXT NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_mr_hh ON meter_readings (household_id, reading_datetime)`,
  `CREATE TABLE IF NOT EXISTS bills (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    utility_account_id VARCHAR(120) NOT NULL,
    utility_type VARCHAR(20) NOT NULL,
    provider_name VARCHAR(200) NOT NULL,
    tariff_category VARCHAR(64) NOT NULL,
    origin VARCHAR(32) NOT NULL DEFAULT 'official_bill',
    billing_start_date VARCHAR(20) NOT NULL,
    billing_end_date VARCHAR(20) NOT NULL,
    billing_days INTEGER NOT NULL DEFAULT 30,
    previous_reading NUMERIC(14,3) NULL,
    current_reading NUMERIC(14,3) NULL,
    consumed_units NUMERIC(14,3) NOT NULL DEFAULT 0,
    energy_or_usage_charge NUMERIC(14,2) NOT NULL DEFAULT 0,
    fixed_or_service_charge NUMERIC(14,2) NOT NULL DEFAULT 0,
    sewerage_charge NUMERIC(14,2) NOT NULL DEFAULT 0,
    taxes_and_levies NUMERIC(14,2) NOT NULL DEFAULT 0,
    previous_outstanding_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
    additional_charges NUMERIC(14,2) NOT NULL DEFAULT 0,
    adjustments_and_discounts NUMERIC(14,2) NOT NULL DEFAULT 0,
    current_period_total NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_payable NUMERIC(14,2) NOT NULL DEFAULT 0,
    issue_date VARCHAR(20) NOT NULL,
    due_date VARCHAR(20) NOT NULL,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid',
    paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    last_payment_date VARCHAR(20) NULL,
    payment_reference VARCHAR(120) NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_bills_hh ON bills (household_id, billing_end_date)`,
  `CREATE TABLE IF NOT EXISTS payments (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    bill_id VARCHAR(120) NOT NULL,
    utility_type VARCHAR(20) NOT NULL,
    amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    payment_date VARCHAR(20) NOT NULL,
    method VARCHAR(32) NOT NULL DEFAULT 'online_banking',
    reference_number VARCHAR(120) NULL,
    notes TEXT NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_payments_hh ON payments (household_id, payment_date)`,
  `CREATE TABLE IF NOT EXISTS appliances (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    room_id VARCHAR(120) NULL,
    name VARCHAR(200) NOT NULL,
    category VARCHAR(64) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    calculation_mode VARCHAR(40) NOT NULL,
    rated_watts NUMERIC(10,2) NOT NULL DEFAULT 0,
    standby_watts NUMERIC(10,2) NOT NULL DEFAULT 0,
    daily_operating_hours NUMERIC(6,2) NOT NULL DEFAULT 0,
    operating_days_per_week NUMERIC(5,2) NOT NULL DEFAULT 7,
    duty_cycle NUMERIC(5,3) NOT NULL DEFAULT 1.000,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_appliances_hh ON appliances (household_id)`,
  `CREATE TABLE IF NOT EXISTS water_activities (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    room_id VARCHAR(120) NULL,
    name VARCHAR(200) NOT NULL,
    category VARCHAR(64) NOT NULL,
    calculation_mode VARCHAR(40) NOT NULL,
    frequency_scope VARCHAR(32) NOT NULL DEFAULT 'per_quantity',
    applicable_quantity NUMERIC(8,2) NOT NULL DEFAULT 1,
    flow_rate_lpm NUMERIC(8,2) NOT NULL DEFAULT 0,
    minutes_per_use NUMERIC(8,2) NOT NULL DEFAULT 0,
    uses_per_day NUMERIC(8,2) NOT NULL DEFAULT 0,
    litres_per_use NUMERIC(10,2) NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_water_hh ON water_activities (household_id)`,
  `CREATE TABLE IF NOT EXISTS budgets (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    month_key VARCHAR(20) NOT NULL DEFAULT 'default',
    electricity_cost_budget NUMERIC(14,2) NULL,
    water_cost_budget NUMERIC(14,2) NULL,
    combined_cost_budget NUMERIC(14,2) NULL,
    monthly_savings_target NUMERIC(14,2) NULL,
    is_recurring_default BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_budgets_hh ON budgets (household_id)`,
  `CREATE TABLE IF NOT EXISTS consumption_events (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    utility_type VARCHAR(20) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    title VARCHAR(200) NOT NULL,
    start_date VARCHAR(20) NOT NULL,
    end_date VARCHAR(20) NULL,
    notes TEXT NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_events_hh ON consumption_events (household_id)`,
  `CREATE TABLE IF NOT EXISTS leak_tests (
    id VARCHAR(120) PRIMARY KEY,
    household_id VARCHAR(120) NOT NULL,
    meter_id VARCHAR(120) NOT NULL,
    start_datetime VARCHAR(40) NOT NULL,
    end_datetime VARCHAR(40) NOT NULL,
    start_reading NUMERIC(14,3) NOT NULL DEFAULT 0,
    end_reading NUMERIC(14,3) NOT NULL DEFAULT 0,
    duration_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
    loss_litres_per_hour NUMERIC(10,3) NOT NULL DEFAULT 0,
    suspected_leak BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_leak_hh ON leak_tests (household_id)`,
  `CREATE TABLE IF NOT EXISTS customer_inquiries (
    id VARCHAR(120) PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    contact VARCHAR(200) NULL,
    property_type VARCHAR(120) NOT NULL,
    topic VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    created_at VARCHAR(40) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS household_sync_bundles (
    bundle_key VARCHAR(64) PRIMARY KEY,
    exported_at VARCHAR(40) NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(120) PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    display_name VARCHAR(160) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    password_salt VARCHAR(128) NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_sessions (
    token_hash VARCHAR(128) PRIMARY KEY,
    user_id VARCHAR(120) NOT NULL,
    expires_at VARCHAR(40) NOT NULL,
    created_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions (user_id)`
];

const globalForNeon = globalThis as unknown as {
  __neonPool?: Pool;
  __neonSchemaReady?: Promise<void>;
};

export function isNeonConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getNeonPool(): Pool {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "DATABASE_URL is not configured. Set your Neon PostgreSQL URL in .env.local or Vercel environment variables."
    );
  }
  if (!globalForNeon.__neonPool) {
    globalForNeon.__neonPool = new Pool({ connectionString: url });
  }
  return globalForNeon.__neonPool;
}

export async function ensureNeonSchema(): Promise<Pool> {
  const pool = getNeonPool();
  if (!globalForNeon.__neonSchemaReady) {
    globalForNeon.__neonSchemaReady = (async () => {
      const probe = await pool.query<{
        t1: string | null;
        t2: string | null;
        t3: string | null;
        t4: string | null;
      }>(
        "SELECT to_regclass('public.users') AS t1, to_regclass('public.households') AS t2, to_regclass('public.user_sessions') AS t3, to_regclass('public.household_sync_bundles') AS t4"
      );
      const row = probe.rows[0];
      if (row?.t1 && row?.t2 && row?.t3 && row?.t4) {
        return;
      }
      for (const stmt of SCHEMA_STATEMENTS) {
        await pool.query(stmt);
      }
    })().catch((err) => {
      globalForNeon.__neonSchemaReady = undefined;
      throw err;
    });
  }
  await globalForNeon.__neonSchemaReady;
  return pool;
}

export async function getLiveCounts(
  queryable: Pick<Pool, "query"> | Pick<PoolClient, "query">
): Promise<Record<string, number>> {
  const res = await queryable.query<Record<string, number>>(`
    SELECT
      (SELECT COUNT(*)::int FROM households) AS households,
      (SELECT COUNT(*)::int FROM bills) AS bills,
      (SELECT COUNT(*)::int FROM appliances) AS appliances,
      (SELECT COUNT(*)::int FROM water_activities) AS water_activities,
      (SELECT COUNT(*)::int FROM meter_readings) AS meter_readings,
      (SELECT COUNT(*)::int FROM payments) AS payments,
      (SELECT COUNT(*)::int FROM budgets) AS budgets,
      (SELECT COUNT(*)::int FROM consumption_events) AS consumption_events,
      (SELECT COUNT(*)::int FROM leak_tests) AS leak_tests,
      (SELECT COUNT(*)::int FROM customer_inquiries) AS customer_inquiries
  `);
  const row = res.rows[0] ?? {};
  return {
    households: Number(row.households ?? 0),
    bills: Number(row.bills ?? 0),
    appliances: Number(row.appliances ?? 0),
    water_activities: Number(row.water_activities ?? 0),
    meter_readings: Number(row.meter_readings ?? 0),
    payments: Number(row.payments ?? 0),
    budgets: Number(row.budgets ?? 0),
    consumption_events: Number(row.consumption_events ?? 0),
    leak_tests: Number(row.leak_tests ?? 0),
    customer_inquiries: Number(row.customer_inquiries ?? 0)
  };
}
