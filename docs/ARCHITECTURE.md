# UtilitySense - System Architecture

## Layer Breakdown

```text
scripts/
  init-neon.mjs       # CLI schema initializer (`npm run db:init`)

src/
  app/                # Next.js 15 App Router routes, root layout, manifest & /api/* route handlers
  components/         # Reusable shadcn/ui primitives, AppBootProvider & ScanExtractModal
  config/             # Verified default PUCSL/NWSDB tariff versions & preset libraries
  database/           # Dexie.js IndexedDB schema (v1–v3) & reference system config seeding
  engines/            # Pure, framework-agnostic calculation & analytics engines (fully unit-tested)
    schedule.ts            # per-date schedule resolution, time-of-day bands
    applianceEnergy.ts     # day-by-day appliance engine (history, logs, standby, explanations)
    electricityConsumption.ts  # original API, delegates to applianceEnergy for period calculations
    waterUsage.ts          # day-by-day water engine (history, logs, tank-fill guard, members/fixtures)
    billInvestigation.ts   # actual vs estimated per bill, missing items, steps
    rootCause.ts           # rule-based bill-change decomposition (units + cost)
    dataQuality.ts         # input issues, data-source classes, reliability scoring
    measurement.ts         # applying smart-plug / label / nameplate measurements
    targets.ts             # target allowance & reduction plans
    electricityTariff.ts
    waterConsumption.ts
    waterTariff.ts
    meterReadings.ts
    reconciliation.ts
    forecasting.ts
    insights.ts
    budget.ts
    simulation.ts
    leakDetection.ts
  hooks/              # Reactive Dexie live-query + memoized engine orchestration (useHouseholdData)
  layouts/            # Responsive AppLayout (Desktop collapsible sidebar + Mobile 5-tab bar & Add sheet)
  lib/                # Server helpers: Neon Postgres pool + 18-table DDL, scrypt/bearer auth, Cloudinary signing
  locales/            # Translation dictionaries for English (en), Sinhala (si), and Tamil (ta)
  repositories/       # Storage abstraction (IStorageRepository -> DexieStorageRepository)
  services/           # Client services: backendSync (Neon API), cloudinaryClient, ocrParser, entitlements,
                      #   inventoryHistory (effective-dated appliance / water activity edits)
  store/              # Zustand persisted UI preferences (theme, locale, active household, date range, session)
  tests/              # Vitest calculation & IndexedDB persistence test suite
  types/              # Strict TypeScript domain models for all database entities
  utils/              # Currency/number formatting & Asia/Colombo calendar-safe date helpers
  views/              # Client screen implementations mounted by App Router page wrappers
```

## Storage, Cloud Sync & Media Architecture

- **Neon PostgreSQL Serverless Backend (`src/lib/neon.ts`, `src/lib/schema.sql`, `src/app/api/*`)**: Node runtime Next.js Route Handlers backed by `@neondatabase/serverless` (`DATABASE_URL`) provide `scrypt` account registration/login (`users`, `user_sessions`) and transactional scoped batch sync across all 18 Postgres tables.
- **Cloudinary Signed Attachments (`src/lib/cloudinary.ts`, `src/app/api/cloudinary/*`, `src/services/cloudinaryClient.ts`)**: Authenticated users request short-lived server signatures for direct Cloudinary uploads (`utilitysense/<userId>`) and clean up deleted bill/meter proofs via `/api/cloudinary/delete`; falls back cleanly to local data URLs when Cloudinary environment variables are not set.
- **Automatic Sync & Offline Cache (`src/services/backendSync.ts`)**: Once authenticated, Dexie table hooks automatically debounce and push changes cleanly to `/api/sync/push` while maintaining local IndexedDB (`UtilitySenseDB`) caching.
- **Repository Abstraction**: `src/repositories/storageAdapter.ts` exposes `exportFullBundle()`, `importBundle()`, and `clearAllHouseholdData()`.
- **Account Plans & Entitlements**: `src/services/entitlements.ts` enforces Free vs. Pro/Family property quotas per signed-in account.

## Investigation data model (Dexie v3)

These tables were added in Dexie schema version 3. They travel inside the same `ExportBundle` JSON that `/api/sync/push` stores per household, so the Neon schema did not change. Older bundles without them still import, because the arrays are optional.

| Table | Purpose |
|---|---|
| `applianceUsageLogs` | Actual hours, cycles or kWh for one appliance on one date. Replaces that day's schedule. |
| `applianceMeasurements` | Smart plug, sub-meter, isolation, label or nameplate measurements, and whether each was applied. |
| `waterActivityLogs` | Actual litres or uses for one activity on one date. |
| `waterFlowMeasurements` | Bucket-and-timer flow tests: container litres, seconds and L/min. |
| `investigationReports` | Saved snapshots of a bill investigation: totals plus the full JSON payload. |

Existing tables also gained optional fields:

- schedule pattern, seasonal rules, temporary changes and time-of-day hours
- `wattageSource`
- water `fixtureName`, `memberId`, `tankFillRole` and `flowSource`

`ApplianceHistory` and `WaterActivityHistory` are the source of truth for past specifications.

## Investigation screens

| Route | View |
|---|---|
| `/dashboard` | Investigation-first home: utility status, actual vs estimated, top consumers, peak time, recent change, savings |
| `/investigate?utility=&bill=&compare=` | Bill investigation and root-cause report |
| `/appliances/ranking` | Appliance ranking with sorts and filters |
| `/electricity/time-of-day` | Morning, afternoon, evening and night bands |
| `/usage-log` | Actual usage logs for appliances and water |
| `/measure` (`?tab=water`) | Measurement assistant and flow test |
| `/data-quality` | Source mix, reliability and ranked issues |
| `/forecast` | Forecast, target allowance and reduction plan |

Mobile navigation has five tabs: Home, Electricity, Water, Insights and More. A floating quick-add button opens the Quick Actions sheet; it is hidden on `/new`, `/edit` and onboarding routes so it never covers a form's Save button. Bills and payments are still available, but they sit under "Account & billing" in the sidebar and the More hub.
