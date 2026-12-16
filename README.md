# UtilitySense - Electricity & Water Consumption Investigation

**Where did my electricity and water go? Why did my bill go up? What can I change?**

UtilitySense is a mobile-first Next.js application built with React, TypeScript, Tailwind CSS, Recharts, Dexie.js (IndexedDB), Neon PostgreSQL (`@neondatabase/serverless`), and Cloudinary to help residential households manage electricity bills, water bills, appliance inventories, water activities, meter readings, monthly budgets, leak diagnostics, and actionable utility savings.

Initially tailored for **Sri Lankan residential households** (CEB / EDL, LECO, and NWSDB with verified PUCSL and NWSDB Gazette schedules), the architecture supports multiple households, custom providers, currencies, timezones, and localization infrastructure (`en`, `si`, `ta`).

---

## Core Capabilities

### Consumption investigation

Bill tracking is still available, but it is secondary to these features.

- **Investigation dashboard (`/dashboard`)**:
  - this period's usage for each utility
  - actual meter units vs the inventory estimate (coverage %, unexplained or overestimated)
  - top appliance, room, water activity and peak time of day
  - the most recent change in a bill and why
  - potential monthly savings, priced with the full tariff
- **Bill investigation & root cause (`/investigate`)**:
  - actual = current − previous reading; unexplained = actual − estimated; coverage = estimated ÷ actual
  - breakdowns by appliance, room and category
  - standby share and possibly missing appliances
  - questionable assumptions and recommended steps
  - rule-based bill-change decomposition, normalised by billing days. Duration, consumption, tariff, taxes, arrears and adjustments are kept separate. Each finding is labelled confirmed, estimated or possible.
- **Day-by-day appliance engine**:
  - 6 stored methods plus logged hours and logged kWh or cycles
  - duty cycle applied once
  - standby only during off hours
  - weekday/weekend, per-day, seasonal and temporary schedules
  - effective-dated history: edits take an "apply from" date
  - actual usage logs replace the schedule for their day, never adding to it
- **Appliance ranking**, **time-of-day bands** (morning, afternoon, evening, night) and a room view with electricity and water donuts.
- **Measurement assistant (`/measure`)**:
  - smart plug, sub-meter, meter isolation, energy label and nameplate methods
  - safety guidance
  - bucket-and-timer water flow test (L/min = litres × 60 ÷ seconds)
- **Water engine**:
  - fixtures, household members, flow source and logs
  - a **tank-filling guard**: filling a storage tank is supply, not extra use, so it is not counted twice
  - a leak test that requires overlooked uses to be ruled out first and never reports a confirmed leak
- **Data quality (`/data-quality`)**:
  - every figure carries a data-source class, from utility meter to default assumption
  - reliability and completeness scores
  - ranked fixes
- **Forecast & targets (`/forecast`)**:
  - pace forecast
  - daily allowance, e.g. (150 − 110) ÷ 10 days = 4 kWh/day
  - a reduction plan limited to flexible appliances

### Platform & billing

- **Interactive Landing Showcase (`/` / `/welcome`)**: Live Sri Lankan PUCSL & NWSDB bill estimator with 60/180 kWh slab-cliff alerts, on-device e-bill/SMS extraction sandbox, utility priority poll, FAQ accordion, and customer inquiry form synced to Neon PostgreSQL when configured.
- **Personalized Dashboard & Date-Range Filtering**: Current cycle expenses, estimated next bills (electricity & water), budget pace, outstanding balances, day-normalized period comparisons, interactive charts, and explicit provenance labels (`Official Bill`, `Actual Meter`, `Estimated`, `Forecast`).
- **Electricity & Water Bill Management + Cloudinary Receipt Proofs + Local Bill/Meter OCR**: Full billing breakdown (energy/usage, fixed/service, sewerage, SSCL 2.5% / VAT 18%, arrears, adjustments), partial payments, bill/meter photo uploads stored on Cloudinary (with automatic local fallback when Cloudinary env vars are absent), client-side **Tesseract.js WASM OCR** scanning with an **Editable Confirmation Screen**, search, and filters.
- **Electrical Appliance & Water Activity Inventories**: 26 appliance preset categories + 16 water activity categories, 6 electricity calculation modes (rated hours, duty cycle, measured average, per-cycle, measured daily, annual label), standby energy separation without double-counting, flow calibration calculator, and room-level breakdowns.
- **Verified Tariff Engines**:
  - **Electricity**: Version-controlled PUCSL Domestic D-1 schedules (`Jan 2025`, `Jun 2025`, `Oct 2025`, `Apr 2026`, `May 11, 2026` active through `Jul & Nov 2026`), LECO Pre-paid & Domestic ToU, billing-day proration (`Math.floor(limit * days / 30)`), threshold-switching (`<=60`, `61–180`, `>180`), and cross-revision date splitting.
  - **Water**: Independent NWSDB tariff engine (`Gazette 2398/19` & historical `Gazette 2343/28`) with proportional block & service charge proration, optional sewerage, and 18% VAT (SSCL-exempt).
- **Reconciliation, Smart Insights & Forecasting**: Explains _why_ bills increased by separating daily usage changes, cycle duration, tariff slab jumps, fixed charges, and arrears - while guarding against blaming unexplained variances on theft or confirmed leaks.
- **What-If Savings Simulator & Replacement Payback Planner**: Real-time sliders using full household tariff math without touching real inventory until explicitly applied.
- **Water Leak Detection Assistant**: Controlled zero-use meter difference test (`L/hour`, monthly loss, NWSDB cost impact) with practical EPA WaterSense fixture checks.
- **Authenticated Neon PostgreSQL Persistence & Cloudinary Media**: Next.js Route Handlers (`src/app/api/*`) backed by Neon serverless PostgreSQL (`src/lib/neon.ts`, `src/lib/schema.sql`) with `scrypt` authentication, SHA-256 session tokens, multi-device workspace synchronization, signed Cloudinary uploads (`src/lib/cloudinary.ts`), JSON/CSV/PDF exports, local IndexedDB offline cache, and `/pricing` account tiers.

---

## Project Layout

```text
public/               # App icons & static assets
scripts/
  init-neon.mjs       # CLI helper for initializing the 18 Neon PostgreSQL tables
src/
  app/                # Next.js App Router pages, layouts, manifest & serverless API routes (/api/*)
  components/         # Reusable shadcn/ui primitives, AppBootProvider, & ScanExtractModal
  config/             # Verified default PUCSL/NWSDB tariff versions & preset libraries
  database/           # Dexie.js IndexedDB schema (v1) & reference system config seeding
  engines/            # Pure, framework-agnostic calculation & analytics engines
  hooks/              # Reactive Dexie live-query + memoized engine orchestration
  layouts/            # Responsive AppLayout (Desktop collapsible sidebar + Mobile 5-tab bar)
  lib/                # Server-only Neon pool/schema, scrypt/bearer auth, & Cloudinary signature helpers
  locales/            # Translation dictionaries for English (en), Sinhala (si), and Tamil (ta)
  repositories/       # Storage abstraction (IStorageRepository -> DexieStorageRepository)
  services/           # Client services (Neon sync API, Cloudinary client upload, OCR parser, entitlements)
  store/              # Zustand persisted UI preferences & active session
  tests/              # Vitest calculation & IndexedDB persistence test suite
  types/              # Strict TypeScript domain models
  utils/              # Currency/number formatting & Asia/Colombo calendar-safe date helpers
  views/              # Client screen components rendered by Next.js App Router pages
tests/e2e/            # Playwright end-to-end verification tests
```

---

## Local Development & Vercel Deployment

### Prerequisites

- Node.js `>= 20` (tested on `v22.17.0`)
- npm `>= 10`
- A free **Neon PostgreSQL** project (`DATABASE_URL`)
- A free **Cloudinary** account (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`)

### Setup & Commands

```bash
# Install dependencies
npm install

# Start Next.js development server (http://localhost:3000)
npm run dev

# Initialize/verify the 18 Neon PostgreSQL tables
npm run db:init

# Run TypeScript type check
npm run lint

# Run unit & integration tests (Vitest)
npm run test

# Create optimized production build (.next/) & start Next.js server
npm run build
npm start

# Run Playwright end-to-end tests (Mobile Chrome 390 px + Desktop Chrome 1440 px)
npx playwright test
```

### Environment Variables (`.env.local` & Vercel Project Settings)

1. Copy `.env.example` to `.env.local` for local dev and add those same variables in **Vercel Project -> Settings -> Environment Variables**:
   - `DATABASE_URL` - Neon pooled PostgreSQL connection string (`?sslmode=require`)
   - `CLOUDINARY_CLOUD_NAME` - Cloudinary cloud name
   - `CLOUDINARY_API_KEY` - Cloudinary API key
   - `CLOUDINARY_API_SECRET` - Cloudinary API secret (server-only, never exposed to client)
2. Run `npm run db:init` once against your Neon `DATABASE_URL` (the API also runs `ensureNeonSchema()` automatically on first Neon query).

---

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Calculation Engine Methodology](docs/CALCULATION_ENGINE.md)
- [Tariff Research & Verification Log](docs/TARIFF_VERIFICATION.md)
- [Implementation Progress & Limitations](docs/PROGRESS.md)

---

## Known Limitations

- **Local OCR Language Pack & Smart Meter Hardware**: Bill & meter image OCR runs 100% locally in-browser via Tesseract.js WASM (first-time English OCR language data download requires internet access if not cached; pasted e-bill/SMS extraction works 100% offline). Uploaded attachment photos optionally persist via signed Cloudinary uploads when `CLOUDINARY_*` env vars are configured.
- **Browser Notifications**: Due-date web notifications rely on browser/OS permissions and only fire when allowed by the browser environment.
- **NWSDB Web Calculator API vs Gazette 2398/19**: As documented in `docs/TARIFF_VERIFICATION.md`, NWSDB's public `DirectPay` API still returned legacy Gazette 2343/28 unit rates during verification on `2026-12-02` despite Gazette 2398/19 being legally active; both versions are included and editable.
- **Estimates are models, not measurements**:
  - Inventory figures depend on the wattage, hours and flow you enter.
  - Typical kWh for commonly missed appliances and the assumed time-of-day profiles are illustrative.
  - Reliability scores are heuristic weights, not statistical confidence.
- **No device integrations**:
  - Smart plug and sub-meter readings are entered by hand.
  - There is no live connection to plugs, smart meters or utility accounts.
- **Time of day stops at four bands**: there is no hourly load curve.
- See [docs/PROGRESS.md](docs/PROGRESS.md) for the full list.
