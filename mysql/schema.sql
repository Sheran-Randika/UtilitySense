-- UtilitySense — Local & Production MySQL Database Schema (MySQL 8.0+ / 9.1+)
CREATE DATABASE IF NOT EXISTS utilitysense
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE utilitysense;

CREATE TABLE IF NOT EXISTS user_profiles (
  id VARCHAR(120) PRIMARY KEY,
  display_name VARCHAR(200) NOT NULL,
  email VARCHAR(255) NULL,
  preferred_currency VARCHAR(10) NOT NULL DEFAULT 'LKR',
  preferred_language VARCHAR(10) NOT NULL DEFAULT 'en',
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Colombo',
  onboarding_completed TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS households (
  id VARCHAR(120) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  country_code VARCHAR(10) NOT NULL DEFAULT 'LK',
  currency VARCHAR(10) NOT NULL DEFAULT 'LKR',
  currency_symbol VARCHAR(10) NOT NULL DEFAULT 'Rs.',
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Colombo',
  house_type VARCHAR(32) NOT NULL DEFAULT 'house',
  room_count INT NOT NULL DEFAULT 1,
  occupants_count INT NOT NULL DEFAULT 1,
  billing_cycle_start_day INT NOT NULL DEFAULT 1,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS household_members (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  name VARCHAR(160) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'adult',
  daily_home_hours DECIMAL(5,2) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_members_hh (household_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rooms (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  name VARCHAR(160) NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'custom',
  floor VARCHAR(64) NULL,
  area_sq_ft DECIMAL(10,2) NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_rooms_hh (household_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS utility_accounts (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  utility_type VARCHAR(20) NOT NULL,
  provider_id VARCHAR(120) NOT NULL,
  provider_name VARCHAR(200) NOT NULL,
  account_number VARCHAR(100) NULL,
  account_label VARCHAR(160) NOT NULL,
  tariff_category VARCHAR(64) NOT NULL,
  tariff_plan_id VARCHAR(120) NULL,
  billing_cycle_start_day INT NOT NULL DEFAULT 1,
  has_sewerage_connection TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_accounts_hh (household_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS meters (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  utility_account_id VARCHAR(120) NOT NULL,
  utility_type VARCHAR(20) NOT NULL,
  meter_number VARCHAR(100) NOT NULL,
  label VARCHAR(160) NOT NULL,
  unit VARCHAR(16) NOT NULL,
  initial_reading DECIMAL(14,3) NOT NULL DEFAULT 0,
  current_reading DECIMAL(14,3) NOT NULL DEFAULT 0,
  installed_at VARCHAR(40) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_meters_hh (household_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS meter_readings (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  meter_id VARCHAR(120) NOT NULL,
  utility_type VARCHAR(20) NOT NULL,
  reading_datetime VARCHAR(40) NOT NULL,
  value DECIMAL(14,3) NOT NULL,
  unit VARCHAR(16) NOT NULL,
  source VARCHAR(48) NOT NULL DEFAULT 'manual',
  notes TEXT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_mr_hh (household_id, reading_datetime)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bills (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  utility_account_id VARCHAR(120) NOT NULL,
  utility_type VARCHAR(20) NOT NULL,
  provider_name VARCHAR(200) NOT NULL,
  tariff_category VARCHAR(64) NOT NULL,
  origin VARCHAR(32) NOT NULL DEFAULT 'official_bill',
  billing_start_date VARCHAR(20) NOT NULL,
  billing_end_date VARCHAR(20) NOT NULL,
  billing_days INT NOT NULL DEFAULT 30,
  previous_reading DECIMAL(14,3) NULL,
  current_reading DECIMAL(14,3) NULL,
  consumed_units DECIMAL(14,3) NOT NULL DEFAULT 0,
  energy_or_usage_charge DECIMAL(14,2) NOT NULL DEFAULT 0,
  fixed_or_service_charge DECIMAL(14,2) NOT NULL DEFAULT 0,
  sewerage_charge DECIMAL(14,2) NOT NULL DEFAULT 0,
  taxes_and_levies DECIMAL(14,2) NOT NULL DEFAULT 0,
  previous_outstanding_balance DECIMAL(14,2) NOT NULL DEFAULT 0,
  additional_charges DECIMAL(14,2) NOT NULL DEFAULT 0,
  adjustments_and_discounts DECIMAL(14,2) NOT NULL DEFAULT 0,
  current_period_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_payable DECIMAL(14,2) NOT NULL DEFAULT 0,
  issue_date VARCHAR(20) NOT NULL,
  due_date VARCHAR(20) NOT NULL,
  payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid',
  paid_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  last_payment_date VARCHAR(20) NULL,
  payment_reference VARCHAR(120) NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_bills_hh (household_id, billing_end_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  bill_id VARCHAR(120) NOT NULL,
  utility_type VARCHAR(20) NOT NULL,
  amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  payment_date VARCHAR(20) NOT NULL,
  method VARCHAR(32) NOT NULL DEFAULT 'online_banking',
  reference_number VARCHAR(120) NULL,
  notes TEXT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_payments_hh (household_id, payment_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS appliances (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  room_id VARCHAR(120) NULL,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(64) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  calculation_mode VARCHAR(40) NOT NULL,
  rated_watts DECIMAL(10,2) NOT NULL DEFAULT 0,
  standby_watts DECIMAL(10,2) NOT NULL DEFAULT 0,
  daily_operating_hours DECIMAL(6,2) NOT NULL DEFAULT 0,
  operating_days_per_week DECIMAL(5,2) NOT NULL DEFAULT 7,
  duty_cycle DECIMAL(5,3) NOT NULL DEFAULT 1.000,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_appliances_hh (household_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS water_activities (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  room_id VARCHAR(120) NULL,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(64) NOT NULL,
  calculation_mode VARCHAR(40) NOT NULL,
  frequency_scope VARCHAR(32) NOT NULL DEFAULT 'per_quantity',
  applicable_quantity DECIMAL(8,2) NOT NULL DEFAULT 1,
  flow_rate_lpm DECIMAL(8,2) NOT NULL DEFAULT 0,
  minutes_per_use DECIMAL(8,2) NOT NULL DEFAULT 0,
  uses_per_day DECIMAL(8,2) NOT NULL DEFAULT 0,
  litres_per_use DECIMAL(10,2) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_water_hh (household_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS budgets (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  month_key VARCHAR(20) NOT NULL DEFAULT 'default',
  electricity_cost_budget DECIMAL(14,2) NULL,
  water_cost_budget DECIMAL(14,2) NULL,
  combined_cost_budget DECIMAL(14,2) NULL,
  monthly_savings_target DECIMAL(14,2) NULL,
  is_recurring_default TINYINT(1) NOT NULL DEFAULT 1,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_budgets_hh (household_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS consumption_events (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  utility_type VARCHAR(20) NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  start_date VARCHAR(20) NOT NULL,
  end_date VARCHAR(20) NULL,
  notes TEXT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_events_hh (household_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS leak_tests (
  id VARCHAR(120) PRIMARY KEY,
  household_id VARCHAR(120) NOT NULL,
  meter_id VARCHAR(120) NOT NULL,
  start_datetime VARCHAR(40) NOT NULL,
  end_datetime VARCHAR(40) NOT NULL,
  start_reading DECIMAL(14,3) NOT NULL DEFAULT 0,
  end_reading DECIMAL(14,3) NOT NULL DEFAULT 0,
  duration_minutes DECIMAL(10,2) NOT NULL DEFAULT 0,
  loss_litres_per_hour DECIMAL(10,3) NOT NULL DEFAULT 0,
  suspected_leak TINYINT(1) NOT NULL DEFAULT 0,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_leak_hh (household_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_inquiries (
  id VARCHAR(120) PRIMARY KEY,
  device_id VARCHAR(120) NULL,
  name VARCHAR(160) NOT NULL,
  contact VARCHAR(200) NULL,
  property_type VARCHAR(120) NOT NULL,
  topic VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS anonymous_preferences (
  device_id VARCHAR(120) PRIMARY KEY,
  personal_focus VARCHAR(32) NOT NULL DEFAULT 'balanced',
  dismissed_insight_ids JSON NULL,
  active_household_id VARCHAR(120) NULL,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS household_sync_bundles (
  bundle_key VARCHAR(64) PRIMARY KEY,
  device_id VARCHAR(120) NULL,
  exported_at VARCHAR(40) NOT NULL,
  payload_json LONGTEXT NOT NULL,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;
