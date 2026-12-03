# UtilitySense — System Architecture

## Layer Breakdown

```
src/
  components/         # Reusable shadcn/ui primitives & common UI wrappers (CommonUI.tsx)
  config/             # Verified default PUCSL/NWSDB tariff versions & preset libraries
  database/           # Dexie.js IndexedDB schema (v1) & isolated Demo Mode seed generator
  engines/            # Pure, framework-agnostic calculation & analytics engines (fully unit-tested)
    electricityConsumption.ts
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
  locales/            # Translation dictionaries for English (en), Sinhala (si), and Tamil (ta)
  pages/              # All 30+ functional routes covering onboarding, CRUD, analytics, tools & settings
  repositories/       # Storage abstraction (IStorageRepository -> DexieStorageRepository)
  services/           # Optional non-destructive Supabase snapshot sync with conflict detection
  store/              # Zustand persisted UI preferences (theme, locale, active household, date range)
  tests/              # Vitest calculation & IndexedDB persistence test suite
  types/              # Strict TypeScript domain models for all 25+ database entities
  utils/              # Currency/number formatting & Asia/Colombo calendar-safe date helpers
```

## Storage & Offline-First Design
- **Local MySQL Persistence (`mysql/schema.sql`, `server/`)**: Express + `mysql2` API (`server/index.mjs` on port `4000`, proxied via `/api`) persists normalized SQL tables (`households`, `bills`, `payments`, `appliances`, `water_activities`, `meters`, `meter_readings`, `budgets`, `consumption_events`, `leak_tests`, `customer_inquiries`, `anonymous_preferences`, and `household_sync_bundles`) inside MySQL database `utilitysense` (default `127.0.0.1:3306`, compatible with WAMP MySQL or `./mysql-data` via `.env`).
- **Automatic Dual Persistence (`src/services/mysqlSync.ts`)**: Dexie table hooks automatically push changes inside transactional SQL batches whenever the backend API is reachable, while keeping offline IndexedDB (`UtilitySenseDB`) functional standalone.
- **Repository Abstraction**: `src/repositories/storageAdapter.ts` exposes `exportFullBundle()`, `importBundle()`, `clearDemoRecords()`, and `clearAllHouseholdData()`.
- **Optional Cloud Sync & RLS Subscriptions**: `src/services/supabaseSync.ts` provides password/magic-link sign-in, push/pull cloud snapshots, and reads server-verified subscription tiers from `public.subscriptions`. `supabase/schema.sql` enforces Row-Level Security (`SELECT`-only on `subscriptions` so payment webhooks exclusively govern billing status).
- **Login-Free Personalization & Entitlements**: `src/store/useAppStore.ts` issues an anonymous local `deviceId` (persisting UI preferences, personal utility focus, and dismissed insights cleanly without login), while `src/services/entitlements.ts` enforces Free vs. Pro limits with a transparent local Preview Mode.
- **Demo Data Isolation**: Every sample record is tagged `isDemo: true` with `demo_*` IDs so `clearDemoRecords()` cleanly removes sample data without touching real user households.
