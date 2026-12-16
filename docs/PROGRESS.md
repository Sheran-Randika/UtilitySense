# Implementation Progress & Known Limitations

Status of the "Intelligent Electricity and Water Consumption Investigation System" refactor, as of 2026-12-16.

The stack is unchanged:

- Next.js 15 App Router and React 18
- Dexie IndexedDB as the local store, synced to Neon PostgreSQL
- Tailwind and Recharts

Defaults are Sri Lanka, LKR, Asia/Colombo, CEB/LECO/NWSDB, kWh, m³ and litres.

## Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run test` (Vitest) | 52 / 52 pass: 26 original tests + 26 investigation and acceptance tests in `src/tests/investigation.test.ts` |
| `npm run build` | succeeds; all new routes compile |
| `npx playwright test` | 8 / 8 pass on Mobile Chrome 390 px and Desktop Chrome 1440 px: full journey, all routes with an h1 and no horizontal overflow, superadmin, email verification |

## Implemented

| Area | Where |
|---|---|
| Investigation-first dashboard | `DashboardPage.tsx` |
| Bill investigation: actual, estimated, unexplained, coverage, breakdowns, missing items, overestimation warning, steps, saved reports | `billInvestigation.ts`, `InvestigationPage.tsx` |
| Root-cause analysis: billing-day normalisation, tariff, tax and arrears separation, confirmed / estimated / possible labels | `rootCause.ts` |
| Day-by-day appliance engine with 8 methods, single duty cycle, standby and explanations | `applianceEnergy.ts` |
| Advanced schedules: weekday/weekend, per-day, seasonal, temporary | `schedule.ts`, `ApplianceFormPage.tsx` |
| Effective-dated history with an "apply from" date on edits | `inventoryHistory.ts` |
| Actual usage logs that replace the schedule for their day | `UsageLogPage.tsx` |
| Appliance ranking with sorts and filters | `ApplianceRankingPage.tsx` |
| Time-of-day bands | `TimeOfDayPage.tsx` |
| Rooms with electricity and water breakdowns; inline edit | `RoomsPage.tsx` |
| Measurement assistant with safety guidance; water flow test | `measurement.ts`, `MeasurementPage.tsx` |
| Water: fixtures, members, flow source, tank-fill guard, logs | `waterUsage.ts`, `WaterActivityFormPage.tsx` |
| Water bill investigation; savings opportunities | `billInvestigation.ts` |
| Leak test with an overlooked-use checklist; never confirms a leak | `leakDetection.ts`, `LeakDetectionPage.tsx` |
| Data-source class and reliability on every figure | `dataQuality.ts`, `DataQualityPage.tsx` |
| Forecast, target allowance, reduction plan | `targets.ts`, `ForecastTargetsPage.tsx` |
| Mobile nav (Home, Electricity, Water, Insights, More) and a floating quick-add button | `AppLayout.tsx` |

These pre-existing features were kept and linked from the new screens:

- effective-dated tariff engines
- meter readings
- events timeline
- what-if simulator
- preset library
- bills and payments, now a secondary section
- OCR
- reports and exports

## Known limitations

1. **Estimates are only as good as their inputs.**
   - Typical kWh values for commonly missed appliances and the assumed time-of-day category profiles are illustrative defaults.
   - Reliability weights rank what to improve; they are not statistical confidence intervals.
2. **No device or utility integrations.**
   - Smart plug, sub-meter and smart meter figures are typed in by hand.
   - Nothing connects to plugs, meters or CEB, LECO or NWSDB accounts.
3. **Time-of-day resolution is four bands**, not hourly. LECO time-of-use pricing is in the tariff library, but band kWh is not priced per time-of-use window on the time-of-day page.
4. **Backfilled history.** Days before an appliance's first history record use its earliest known specification. They are flagged as backfilled, but they may not reflect what really ran then.
5. **Root-cause cost residual.** When the model's tariff pricing does not match the recorded energy and fixed charges, the difference is shown as a "possible" model residual and not assigned to any cause.
6. **Tariff currency.** Tariffs were last verified on 2026-12-02 (see [TARIFF_VERIFICATION.md](TARIFF_VERIFICATION.md)). New PUCSL or NWSDB decisions must be added as new effective-dated versions.
7. **OCR is unchanged.** Local Tesseract.js parsing has not been extended for the new entities.
8. **Sync granularity.** New tables sync inside the per-household JSON bundle. That keeps the Neon schema unchanged, but sync is last-writer-wins for the whole bundle.
