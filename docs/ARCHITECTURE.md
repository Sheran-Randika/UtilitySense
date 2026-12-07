# UtilitySense — System Architecture

## Layer Breakdown

```
backend/
  db.mjs              # MySQL connection pool, .env/.env.local loader, auto-start & schema init
  schema.sql          # MySQL schema (18 tables)
  server.mjs          # Express 5 REST API (:4000) & single-server production SPA host
  dev.mjs             # Development launcher (starts backend :4000 + frontend :3000)

frontend/src/
  components/         # Reusable shadcn/ui primitives & common UI wrappers (CommonUI.tsx)
  config/             # Verified default PUCSL/NWSDB tariff versions & preset libraries
  database/           # Dexie.js IndexedDB schema (v1) & reference system config seeding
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
  services/           # Client services (MySQL sync & auth API client, OCR parser)
  store/              # Zustand persisted UI preferences (theme, locale, active household, date range)
  tests/              # Vitest calculation & IndexedDB persistence test suite
  types/              # Strict TypeScript domain models for all 25+ database entities
  utils/              # Currency/number formatting & Asia/Colombo calendar-safe date helpers
```

## Storage & Offline-First Design
- **MySQL Backend Persistence (`backend/schema.sql`, `backend/server.mjs`, `backend/db.mjs`)**: Express 5 + `mysql2` API (`backend/server.mjs` on port `4000`, proxied via `/api` during dev or serving `dist/` directly via `npm start`) provides `scrypt` account registration/authentication (`users`, `user_sessions`) and transactional persistence across 18 MySQL tables inside database `utilitysense`.
- **Automatic Sync & Offline Cache (`frontend/src/services/mysqlSync.ts`)**: Once authenticated, Dexie table hooks automatically push changes inside transactional SQL batches to MySQL while preserving local IndexedDB (`UtilitySenseDB`) caching for offline PWA availability.
- **Repository Abstraction**: `frontend/src/repositories/storageAdapter.ts` exposes `exportFullBundle()`, `importBundle()`, and `clearAllHouseholdData()`.
- **Account Plans & Entitlements**: `frontend/src/services/entitlements.ts` enforces Free vs. Pro/Family property quotas cleanly per signed-in account.
