# UtilitySense — Smart Home Utility Manager

**Track. Understand. Control. Save.**

UtilitySense is an offline-first, mobile-first progressive web application built with React, TypeScript, Tailwind CSS, Recharts, and Dexie.js (IndexedDB) to help residential households manage electricity bills, water bills, appliance inventories, water activities, meter readings, monthly budgets, leak diagnostics, and actionable utility savings.

Initially tailored for **Sri Lankan residential households** (CEB / EDL, LECO, and NWSDB with verified PUCSL and NWSDB Gazette schedules), the architecture supports multiple households, custom providers, currencies, timezones, and localization infrastructure (`en`, `si`, `ta`).

---

## Core Capabilities

- **Interactive Landing Showcase (`/` / `/welcome`)**: Live Sri Lankan PUCSL & NWSDB bill estimator with 60/180 kWh slab-cliff alerts, on-device e-bill/SMS extraction sandbox, utility priority poll, FAQ accordion, and browser-local customer inquiry form.
- **Personalized Dashboard & Date-Range Filtering**: Current cycle expenses, estimated next bills (electricity & water), budget pace, outstanding balances, day-normalized period comparisons, interactive charts, and explicit provenance labels (`Official Bill`, `Actual Meter`, `Estimated`, `Forecast`).
- **Electricity & Water Bill Management + Local Bill/Meter OCR**: Full billing breakdown (energy/usage, fixed/service, sewerage, SSCL 2.5% / VAT 18%, arrears, adjustments), partial payments, receipt/bill image & PDF attachments (up to 5 MB stored locally), client-side **Tesseract.js WASM OCR** bill & meter photo scanning with automatic field extraction (plus E-Bill/SMS text paste) and a mandatory **Editable Confirmation Screen**, search, and filters.
- **Electrical Appliance & Water Activity Inventories**: 26 appliance preset categories + 16 water activity categories, 6 electricity calculation modes (rated hours, duty cycle, measured average, per-cycle, measured daily, annual label), standby energy separation without double-counting, flow calibration calculator, and room-level breakdowns.
- **Verified Tariff Engines**:
  - **Electricity**: Version-controlled PUCSL Domestic D-1 schedules (`Jan 2025`, `Jun 2025`, `Oct 2025`, `Apr 2026`, `May 11, 2026` active through `Jul & Nov 2026`), LECO Pre-paid & Domestic ToU, billing-day proration (`Math.floor(limit * days / 30)`), threshold-switching (`<=60`, `61–180`, `>180`), and cross-revision date splitting.
  - **Water**: Independent NWSDB tariff engine (`Gazette 2398/19` & historical `Gazette 2343/28`) with proportional block & service charge proration, optional sewerage, and 18% VAT (SSCL-exempt).
- **Reconciliation, Smart Insights & Forecasting**: Explains *why* bills increased by separating daily usage changes, cycle duration, tariff slab jumps, fixed charges, and arrears — while guarding against blaming unexplained variances on theft or confirmed leaks.
- **What-If Savings Simulator & Replacement Payback Planner**: Real-time sliders using full household tariff math without touching real inventory until explicitly applied.
- **Water Leak Detection Assistant**: Controlled zero-use meter difference test (`L/hour`, monthly loss, NWSDB cost impact) with practical EPA WaterSense fixture checks.
- **Authenticated MySQL Persistence & Offline PWA**: Express 5 + MySQL 9 backend (`backend/server.mjs`, `backend/db.mjs`, `backend/schema.sql`) with `scrypt` authentication, SHA-256 session tokens, multi-device MySQL synchronization, JSON/CSV/PDF exports, local IndexedDB offline cache, and `/pricing` account tiers.

---

## Project Layout

```text
backend/
  db.mjs          # MySQL pool, .env/.env.local loader, local MySQL auto-start & schema init
  schema.sql      # MySQL schema (18 tables)
  server.mjs      # Express REST API (:4000) + static frontend serving for production
  dev.mjs         # Launches backend (:4000) and frontend (:3000) together
frontend/
  public/         # PWA icons & static assets
  src/            # React UI, calculation engines, Dexie store, unit tests
  index.html      # Vite HTML entry
tests/e2e/        # Playwright end-to-end verification tests
```

---

## Local Development

### Prerequisites
- Node.js `>= 20` (tested on `v22.17.0`)
- npm `>= 10`

### Setup & Commands

```bash
# Install dependencies
npm install

# Start Backend API (:4000) + Frontend (:3000) together in development
npm run dev

# Start only the Backend Express + MySQL API (port 4000)
npm run backend

# Start only the Frontend Vite dev server (port 3000)
npm run frontend

# Initialize/verify MySQL database & 18 tables
npm run db:init

# Run TypeScript type check
npm run lint

# Run unit & integration tests (Vitest)
npm run test

# Build frontend into dist/ & run single-server production mode (port 4000)
npm run build
npm start

# Run Playwright end-to-end tests
npx playwright test
```

### MySQL Environment Configuration
1. Copy `.env.example` to `.env` or `.env.local` and adjust `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`, and `API_PORT` if needed (defaults match `127.0.0.1:3306/utilitysense`).
2. Initialize/verify the MySQL database schema (`npm run db:init`) and launch the full stack with `npm run dev`.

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
