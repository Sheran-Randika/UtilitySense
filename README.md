# UtilitySense — Smart Home Utility Manager

**Track. Understand. Control. Save.**

UtilitySense is an offline-first, mobile-first progressive web application built with React, TypeScript, Tailwind CSS, Recharts, and Dexie.js (IndexedDB) to help residential households manage electricity bills, water bills, appliance inventories, water activities, meter readings, monthly budgets, leak diagnostics, and actionable utility savings.

Initially tailored for **Sri Lankan residential households** (CEB / EDL, LECO, and NWSDB with verified PUCSL and NWSDB Gazette schedules), the architecture supports multiple households, custom providers, currencies, timezones, and localization infrastructure (`en`, `si`, `ta`).

---

## Core Capabilities

- **Interactive Landing Showcase (`/` / `/welcome`)**: Live Sri Lankan PUCSL & NWSDB bill estimator with 60/180 kWh slab-cliff alerts, interactive household preview profiles, on-device e-bill/SMS extraction demo, utility priority poll, FAQ accordion, and browser-local customer inquiry form.
- **Personalized Dashboard & Date-Range Filtering**: Current cycle expenses, estimated next bills (electricity & water), budget pace, outstanding balances, day-normalized period comparisons, interactive charts, and explicit provenance labels (`Official Bill`, `Actual Meter`, `Estimated`, `Forecast`).
- **Electricity & Water Bill Management + Local Bill/Meter OCR**: Full billing breakdown (energy/usage, fixed/service, sewerage, SSCL 2.5% / VAT 18%, arrears, adjustments), partial payments, receipt/bill image & PDF attachments (up to 5 MB stored locally), client-side **Tesseract.js WASM OCR** bill & meter photo scanning with automatic field extraction (plus E-Bill/SMS text paste) and a mandatory **Editable Confirmation Screen**, search, and filters.
- **Electrical Appliance & Water Activity Inventories**: 26 appliance preset categories + 16 water activity categories, 6 electricity calculation modes (rated hours, duty cycle, measured average, per-cycle, measured daily, annual label), standby energy separation without double-counting, flow calibration calculator, and room-level breakdowns.
- **Verified Tariff Engines**:
  - **Electricity**: Version-controlled PUCSL Domestic D-1 schedules (`Jan 2025`, `Jun 2025`, `Oct 2025`, `Apr 2026`, `May 11, 2026` active through `Jul & Nov 2026`), LECO Pre-paid & Domestic ToU, billing-day proration (`Math.floor(limit * days / 30)`), threshold-switching (`<=60`, `61–180`, `>180`), and cross-revision date splitting.
  - **Water**: Independent NWSDB tariff engine (`Gazette 2398/19` & historical `Gazette 2343/28`) with proportional block & service charge proration, optional sewerage, and 18% VAT (SSCL-exempt).
- **Reconciliation, Smart Insights & Forecasting**: Explains *why* bills increased by separating daily usage changes, cycle duration, tariff slab jumps, fixed charges, and arrears — while guarding against blaming unexplained variances on theft or confirmed leaks.
- **What-If Savings Simulator & Replacement Payback Planner**: Real-time sliders using full household tariff math without touching real inventory until explicitly applied.
- **Water Leak Detection Assistant**: Controlled zero-use meter difference test (`L/hour`, monthly loss, NWSDB cost impact) with practical EPA WaterSense fixture checks.
- **Offline-First PWA + Login-Free Personalization + Optional Pro Sync**: Full JSON export/restore, isolated Demo Mode, anonymous device-local personalization (`deviceId`, focus priority, insight dismissal), `/pricing` tier showcase & local Preview Mode, installable PWA shell, and optional Supabase Auth + RLS-protected `subscriptions` & cloud backups (`supabase/schema.sql`).

---

## Local Development

### Prerequisites
- Node.js `>= 20` (tested on `v22.17.0`)
- npm `>= 10`

### Setup & Commands

```bash
# Install dependencies
npm install

# Start local MySQL + Express API + Vite dev server together (saves directly to MySQL)
npm run dev:mysql

# Initialize/verify MySQL database & 17 tables cleanly
npm run db:init

# Start frontend-only offline mode (IndexedDB)
npm run dev

# Start MySQL backend API server standalone (port 4000)
npm run server

# Run TypeScript type check
npm run lint

# Run unit & integration tests (Vitest)
npm run test

# Build production bundle & PWA service worker
npm run build

# Preview production build
npm run preview

# Run Playwright end-to-end tests
npx playwright test
```

### Optional Cloud Sync Environment Variables
UtilitySense works 100% locally without any API keys or backend. To enable optional Supabase sync:
1. Copy `.env.example` to `.env`.
2. Provide `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (never place a `service_role` key in frontend env files).
3. Execute `supabase/schema.sql` in your Supabase SQL editor to create RLS-protected tables.

---

## Documentation
- [Architecture Overview](docs/ARCHITECTURE.md)
- [Calculation Engine Methodology](docs/CALCULATION_ENGINE.md)
- [Tariff Research & Verification Log](docs/TARIFF_VERIFICATION.md)

---

## Known Limitations
- **Local OCR Language Pack & Smart Meter Hardware**: Bill & meter image OCR runs 100% locally in-browser via Tesseract.js WASM (bill images never leave the device; first-time English OCR language data download requires internet access if not cached, and pasted e-bill/SMS extraction works 100% offline). Live utility smart-meter APIs are not fabricated.
- **Browser Notifications**: Due-date web notifications rely on browser/OS permissions and only fire when allowed by the browser environment.
- **NWSDB Web Calculator API vs Gazette 2398/19**: As documented in `docs/TARIFF_VERIFICATION.md`, NWSDB's public `DirectPay` API still returned legacy Gazette 2343/28 unit rates during verification on `2026-12-02` despite Gazette 2398/19 being legally active; both versions are included and editable.
