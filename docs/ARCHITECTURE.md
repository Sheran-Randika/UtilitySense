# UtilitySense - System Architecture

## Layer Breakdown

```text
scripts/
  init-neon.mjs       # CLI schema initializer (`npm run db:init`)

src/
  app/                # Next.js 15 App Router routes, root layout, manifest & /api/* route handlers
  components/         # Reusable shadcn/ui primitives, AppBootProvider & ScanExtractModal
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
  lib/                # Server helpers: Neon Postgres pool + 18-table DDL, scrypt/bearer auth, Cloudinary signing
  locales/            # Translation dictionaries for English (en), Sinhala (si), and Tamil (ta)
  repositories/       # Storage abstraction (IStorageRepository -> DexieStorageRepository)
  services/           # Client services: backendSync (Neon API), cloudinaryClient, ocrParser, entitlements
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
