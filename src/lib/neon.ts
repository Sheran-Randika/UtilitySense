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
    status VARCHAR(32) NOT NULL DEFAULT 'new',
    admin_notes TEXT NULL,
    reviewed_by VARCHAR(120) NULL,
    reviewed_at VARCHAR(40) NULL,
    updated_at VARCHAR(40) NULL,
    created_at VARCHAR(40) NOT NULL
  )`,
  `ALTER TABLE customer_inquiries ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'new'`,
  `ALTER TABLE customer_inquiries ADD COLUMN IF NOT EXISTS admin_notes TEXT NULL`,
  `ALTER TABLE customer_inquiries ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR(120) NULL`,
  `ALTER TABLE customer_inquiries ADD COLUMN IF NOT EXISTS reviewed_at VARCHAR(40) NULL`,
  `ALTER TABLE customer_inquiries ADD COLUMN IF NOT EXISTS updated_at VARCHAR(40) NULL`,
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
    role VARCHAR(32) NOT NULL DEFAULT 'user',
    plan_tier VARCHAR(32) NOT NULL DEFAULT 'free',
    approval_status VARCHAR(32) NOT NULL DEFAULT 'approved',
    permissions_json TEXT NULL,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    email_verified_at VARCHAR(40) NULL,
    last_login_at VARCHAR(40) NULL,
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(32) NOT NULL DEFAULT 'user'`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS plan_tier VARCHAR(64) NOT NULL DEFAULT 'free'`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR(32) NOT NULL DEFAULT 'approved'`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions_json TEXT NULL`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at VARCHAR(40) NULL`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at VARCHAR(40) NULL`,
  `CREATE TABLE IF NOT EXISTS user_sessions (
    token_hash VARCHAR(128) PRIMARY KEY,
    user_id VARCHAR(120) NOT NULL,
    expires_at VARCHAR(40) NOT NULL,
    created_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS plan_upgrade_requests (
    id VARCHAR(120) PRIMARY KEY,
    user_id VARCHAR(120) NOT NULL,
    requested_tier VARCHAR(32) NOT NULL,
    billing_cycle VARCHAR(20) NOT NULL DEFAULT 'annual',
    payment_reference VARCHAR(160) NULL,
    notes TEXT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    admin_notes TEXT NULL,
    reviewed_by VARCHAR(120) NULL,
    reviewed_at VARCHAR(40) NULL,
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_upgrade_requests_status ON plan_upgrade_requests (status, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_upgrade_requests_user ON plan_upgrade_requests (user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS package_plans (
    tier VARCHAR(64) PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    tagline VARCHAR(320) NOT NULL,
    monthly_price_lkr NUMERIC(14,2) NOT NULL DEFAULT 0,
    annual_price_lkr NUMERIC(14,2) NOT NULL DEFAULT 0,
    monthly_price_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
    annual_price_usd NUMERIC(14,2) NOT NULL DEFAULT 0,
    max_real_households INTEGER NOT NULL DEFAULT 2,
    max_shared_members INTEGER NOT NULL DEFAULT 1,
    features_json TEXT NOT NULL DEFAULT '[]',
    highlighted BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `INSERT INTO package_plans (tier, name, tagline, monthly_price_lkr, annual_price_lkr, monthly_price_usd, annual_price_usd, max_real_households, max_shared_members, features_json, highlighted, is_active, sort_order, updated_at)
   VALUES
     ('free', 'Free', 'Complete utility tracking and bill intelligence in your secure cloud workspace.', 0, 0, 0, 0, 2, 1, '["Up to 2 households","Full PUCSL & NWSDB tariff engines + What-If Simulator","On-device bill scanning & e-bill SMS text extraction","28 appliance presets & 16 water activity presets","Secure cloud account backup, bill photo storage & JSON/CSV/PDF exports"]', FALSE, TRUE, 1, '2026-12-07T00:00:00.000Z'),
     ('pro', 'UtilitySense Pro', 'Multi-property portfolio scale, deeper analytics & priority tariff updates.', 690, 5900, 2.50, 22.00, -1, 2, '["Unlimited households, annexes & secondary properties","Multi-device account synchronization & recovery","Multi-year YoY comparison & sub-meter split worksheets","Priority tariff schedule updates (export automations coming soon)"]', TRUE, TRUE, 2, '2026-12-07T00:00:00.000Z'),
     ('family_pro', 'Family & Property Pro', 'Built for shared households, landlords & multi-unit managers.', 1490, 12900, 5.00, 45.00, -1, 10, '["Everything in UtilitySense Pro","Shared access for up to 10 family members or collaborators (coming soon)","Tenant bill-split summaries & property-wide CSV pack (coming soon)","Dedicated custom regional tariff onboarding support"]', FALSE, TRUE, 3, '2026-12-07T00:00:00.000Z')
   ON CONFLICT (tier) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS household_shares (
    id VARCHAR(120) PRIMARY KEY,
    owner_user_id VARCHAR(120) NOT NULL,
    shared_with_email VARCHAR(255) NOT NULL,
    household_id VARCHAR(120) NULL,
    household_name VARCHAR(200) NOT NULL,
    access_level VARCHAR(32) NOT NULL DEFAULT 'viewer',
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    can_edit_bills BOOLEAN NOT NULL DEFAULT FALSE,
    can_manage_appliances BOOLEAN NOT NULL DEFAULT TRUE,
    can_export_reports BOOLEAN NOT NULL DEFAULT TRUE,
    granted_by VARCHAR(160) NULL,
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_shares_owner ON household_shares (owner_user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_shares_target ON household_shares (shared_with_email)`,
  `CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id VARCHAR(120) PRIMARY KEY,
    user_id VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL,
    code_hash VARCHAR(128) NOT NULL,
    token_hash VARCHAR(128) NOT NULL,
    expires_at VARCHAR(40) NOT NULL,
    used_at VARCHAR(40) NULL,
    created_at VARCHAR(40) NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_email_verify_user ON email_verification_tokens (user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_email_verify_token ON email_verification_tokens (token_hash)`,
  // Security: attempt counters for login, registration, verification and public forms.
  `CREATE TABLE IF NOT EXISTS auth_rate_limits (
    bucket_key VARCHAR(255) PRIMARY KEY,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  // Security: which account owns a household mirror row, so sync can never touch another user's data.
  `ALTER TABLE households ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(120) NULL`,
  `CREATE INDEX IF NOT EXISTS idx_households_owner ON households (owner_user_id)`,
  // Remove internal vendor names from the default plan copy, only where admins have not edited it.
  `UPDATE package_plans SET tagline = 'Complete utility tracking and bill intelligence in your secure cloud workspace.'
   WHERE tier = 'free' AND tagline = 'Complete utility tracking and bill intelligence backed by your Neon workspace.'`,
  `UPDATE package_plans SET features_json = REPLACE(REPLACE(REPLACE(features_json,
     'Neon PostgreSQL account persistence, Cloudinary bill proofs & JSON/CSV/PDF exports', 'Secure cloud account backup, bill photo storage & JSON/CSV/PDF exports'),
     'On-device Tesseract OCR & E-Bill SMS text extraction', 'On-device bill scanning & e-bill SMS text extraction'),
     'Multi-device Neon account synchronization & recovery', 'Multi-device account synchronization & recovery')
   WHERE features_json LIKE '%Neon%' OR features_json LIKE '%Tesseract%' OR features_json LIKE '%Cloudinary%'`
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
      "DATABASE_URL is not configured."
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
        t5: string | null;
        t6: string | null;
        t7: string | null;
        t8: string | null;
        t9: string | null;
        hocol: boolean;
        ucol: boolean;
        upcol: boolean;
        evcol: boolean;
        icol: boolean;
      }>(`
        SELECT
          to_regclass('public.users') AS t1,
          to_regclass('public.households') AS t2,
          to_regclass('public.user_sessions') AS t3,
          to_regclass('public.household_sync_bundles') AS t4,
          to_regclass('public.plan_upgrade_requests') AS t5,
          to_regclass('public.package_plans') AS t6,
          to_regclass('public.household_shares') AS t7,
          to_regclass('public.email_verification_tokens') AS t8,
          to_regclass('public.auth_rate_limits') AS t9,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'households' AND column_name = 'owner_user_id'
          ) AS hocol,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'plan_tier'
          ) AS ucol,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'permissions_json'
          ) AS upcol,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'email_verified'
          ) AS evcol,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'customer_inquiries' AND column_name = 'status'
          ) AS icol
      `);
      const row = probe.rows[0];
      if (
        row?.t1 &&
        row?.t2 &&
        row?.t3 &&
        row?.t4 &&
        row?.t5 &&
        row?.t6 &&
        row?.t7 &&
        row?.t8 &&
        row?.t9 &&
        row?.hocol &&
        row?.ucol &&
        row?.upcol &&
        row?.evcol &&
        row?.icol
      ) {
        const pkgProbe = await pool.query<{ ok: boolean }>(
          `SELECT EXISTS (SELECT 1 FROM package_plans) AS ok`
        );
        if (pkgProbe.rows[0]?.ok) {
          return;
        }
      }
      const hadUsersWithoutVerify = Boolean(row?.t1 && !row?.evcol);
      for (const stmt of SCHEMA_STATEMENTS) {
        await pool.query(stmt);
      }
      if (hadUsersWithoutVerify) {
        await pool.query(
          `UPDATE users
           SET email_verified = TRUE,
               email_verified_at = COALESCE(email_verified_at, created_at)
           WHERE email_verified = FALSE AND email_verified_at IS NULL`
        );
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
