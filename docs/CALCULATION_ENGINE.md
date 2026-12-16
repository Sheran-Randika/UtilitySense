# Calculation Engine Methodology

All engines live in `src/engines/` as pure TypeScript functions. They keep full-precision intermediates and round only at display or currency-settlement boundaries. Every figure an engine produces carries a **data source class** (section 9) so the UI can show how much of a number is measured and how much is assumed.

Acceptance examples from the product specification are locked in by unit tests in `src/tests/investigation.test.ts`. The original engine behaviour is covered by `src/tests/calculations.test.ts`.

---

## 1. Appliance energy (`applianceEnergy.ts`, `schedule.ts`, `electricityConsumption.ts`)

Aligned with **Virginia Cooperative Extension Publication 2901-9014**.

### 1.1 Methods

An appliance has one stored calculation mode. Actual usage logs (section 1.4) can override it for single days.

| # | Method | Daily running kWh |
|---|---|---|
| 1 | `rated_hours` | qty × W × hours ÷ 1000 |
| 2 | `rated_duty_cycle` | qty × W × hours × duty (0–1) ÷ 1000 |
| 3 | `measured_average` | qty × measured average W × hours ÷ 1000 |
| 4 | `per_cycle` | qty × kWh/cycle × cycles that day |
| 5 | `measured_daily` | qty × measured kWh/day |
| 6 | `annual_label` | qty × label kWh/yr ÷ 365 |
| 7 | logged hours | qty × W × logged hours (× duty in duty-cycle mode) ÷ 1000 |
| 8 | logged kWh / cycles | logged kWh, or logged cycles × kWh/cycle |

- **Duty cycle is applied once.** It is used only in `rated_duty_cycle`. A measured average wattage already contains compressor cycling. Data quality (section 8) flags a cycling appliance (fridge, AC, freezer) set to `rated_hours` at 12 h or more per day as *high*: that setup assumes full power and overestimates.
- **Standby** applies only to the hours an appliance is not running: `standbyW × (24 − operating hours) ÷ 1000` for each installed day. Running and standby loads therefore never overlap. Annual-label and measured-daily modes have no separate standby, because the label or measurement already includes it.

### 1.2 Schedules (`schedule.ts`)

For each date, the engine resolves operating hours in this order:

1. **Temporary change**: a date range, inclusive, such as "guests stayed 3–10 June".
2. **Seasonal rule**: a set of months, such as "AC 10 h/day in March–May".
3. **Pattern**:
   - `per_day`: seven separate values, Monday to Sunday.
   - `weekday_weekend`: one value for weekdays and one for weekends.
   - `uniform`: hours on the selected operating days. When fewer than 7 days are selected and no explicit day list applies, an expected-value fraction is used. This matches the original engine.

The test example is a 60 W fan running 8 h on weekdays and 12 h at weekends in June 2026. June has 22 weekdays and 8 weekend days, so 22 × 8 + 8 × 12 = 272 h, which is **16.32 kWh**.

### 1.3 Effective-dated history

`ApplianceHistory` rows are snapshots, each valid over `[effectiveFrom, effectiveTo)`. The engine works day by day and uses the specification that applied on each date.

- When an appliance is edited, the form asks *"apply from"* and records a reason. The previous specification is saved as a snapshot ending on that date.
- Days before the first known record use the earliest known state. They are counted as **backfilled** and shown as such.
- Days before `installationDate` count zero.
- Applying a measurement (section 6) corrects the current specification in place. It writes no history break, so a better measurement does not show up as a "change in usage" in root-cause analysis.

### 1.4 Actual usage logs (no double counting)

An `ApplianceUsageLog` for a date **replaces** that date's schedule; it is never added to it. If two logs exist for the same appliance and date, the one with the latest `updatedAt` wins. The test suite includes a duplicate-log case.

### 1.5 Outputs

`calculateApplianceEnergyDetailed` returns:

- running, standby and total kWh
- operating days and hours
- hourly, daily, weekly, 30-day and annual kWh
- time-of-day bands
- a source breakdown
- counts of logged, backfilled and not-installed days
- a list of **explanation lines** (label, days, kWh, source), shown in the UI's "How was this calculated?" panels

`calculateHouseholdElectricity` adds, for each item:

- share %
- **allocated energy cost**: the energy charge split by kWh share
- **marginal saving if removed**: the whole household bill priced with and without the item

The two cost figures differ because of slab cliffs, and both are shown. The engine also groups by room and category.

## 2. Time of day (`schedule.ts`)

| Band | Hours (Asia/Colombo) | Length |
|---|---|---|
| Morning | 06–12 | 6 h |
| Afternoon | 12–18 | 6 h |
| Evening | 18–22 | 4 h |
| Night | 22–06 | 8 h |

Each appliance's split comes from the first available of:

1. the user's own time-of-day hours
2. an **assumed category profile**, such as evening-heavy lighting or a night-heavy AC
3. an even 24-hour spread

The page labels which source was used. The peak band is the band with the highest kWh **per band-hour**, so the 8-hour night band is not favoured just for being longer. The view stops at bands; it does not show an hourly load curve (see Limitations).

## 3. Bill investigation (`billInvestigation.ts`)

Each investigation compares a bill with the inventory over **exactly the bill's period**.

- **Actual units** = current reading − previous reading (the meter units on the bill).
- **Unexplained** = actual − estimated. A negative value is shown as **"Overestimated by …"**, with a warning that inputs are probably too high.
- **Coverage** = estimated ÷ actual × 100.
- Breakdowns by appliance, room and category, plus standby kWh.
- **Possibly missing appliances**:
  - Categories that are commonly missed and absent from the inventory, such as a fridge, water pump or geyser.
  - Each shows illustrative typical monthly kWh, prorated to the bill's days.
  - Each is marked as fitting the unexplained amount or not.
  - These are suggestions, never contributors.
- **Questionable assumptions**: the data-quality issues for the items involved.
- **Recommended steps**: an ordered checklist, such as reading the meter at night, measuring the top item, or logging a week of AC use.
- **Water** has the same structure, plus:
  - members and fixtures
  - sewerage and VAT
  - savings opportunities
  - a disclaimer that a gap is **not a confirmed leak**

## 4. Root cause of a bill change (`rootCause.ts`)

The rules are fixed and transparent; there is no ML.

**Units decomposition.** Everything is normalised to daily rates first:

- duration effect = previous daily × (current days − previous days)
- intensity effect = (current daily − previous daily) × current days
- item contribution = (current item daily − previous item daily) × current days, from period-specific inventory estimates that use effective-dated history and logs
- unexplained = intensity effect − Σ item contributions

**Contributor kinds:**

- `billing_duration`
- `usage_change`
- `new_item`
- `removed_item`
- `event`: a household event such as guests or travel that overlaps the period
- `unexplained`

**Evidence label** on each contributor:

- **confirmed**: derived from meter or bill figures
- **estimated**: from the inventory model
- **possible**: an event, or the residual

The engine never invents contributors. An item appears only if its modelled daily rate changed by at least `max(0.5 kWh, 1% of the previous units)`. For water the minimum is 0.05 m³.

**Cost decomposition.** The engine prices four scenarios with the effective-dated tariff engine:

| | Units | Days | Tariff |
|---|---|---|---|
| A | previous | previous | previous |
| B | previous daily × current days | current | previous |
| C | current | current | previous |
| D | current | current | current |

- Duration effect = B − A
- Consumption effect = C − B
- Tariff effect = D − C

Taxes, arrears and adjustments come straight from the bill fields, kept apart from consumption. Any remaining gap between the modelled charges and the recorded energy and fixed charges is reported as a **model residual**, labelled "possible".

**Threshold crossings** at 60 and 180 kWh are tested against the 30-day-normalised amount.

The test example: an AC rises +36 kWh, a new kettle adds +15 kWh and 19 kWh stays unexplained. The previous bill spans the 11 May 2026 PUCSL revision, so the tariff effect is non-zero, and the priced drivers reconcile to the bill difference.

## 5. Tariffs (`electricityTariff.ts`, `waterTariff.ts`)

Both tariffs are versioned with effective dates. When a bill period crosses a revision, the bill is split by date and each part is priced with its own version. Electricity block limits are prorated as `Math.floor(limit × days ÷ 30)`, matching PUCSL's `calculator.js`.

Sources and verification dates are in [TARIFF_VERIFICATION.md](TARIFF_VERIFICATION.md). Money is held as numbers and rounded only at settlement (`src/utils/format.ts`).

## 6. Measurement assistant (`measurement.ts`)

| Method | Effect on the appliance |
|---|---|
| Smart plug, sub-meter or meter isolation (kWh over hours) | average W = kWh × 1000 ÷ hours, and the mode switches to `measured_average`. A continuous appliance gets a 24 h schedule with duty 1, because cycling is already in the average. |
| Energy label (kWh/yr) | mode switches to `annual_label` |
| Nameplate label | only `ratedWatts` changes |

Each method returns its own warnings. For example, a measurement shorter than 24 h on a cycling appliance gets a warning.

The safety guidance on the page says:

- never open appliances or meter boxes
- use a plug-in meter rated for the load
- do not use plug meters on fixed-wired geysers, pumps or ACs

## 7. Water (`waterUsage.ts`, `waterConsumption.ts`, `leakDetection.ts`)

- **Flow-based**: litres = L/min × minutes/use × uses × qty.
- **Volume-based**: litres = L/use × uses × qty.
- `measured_daily`: litres per day.
- **Measured flow**: L/min = container L × 60 ÷ seconds. Negative or zero inputs are rejected.
- **Scope guard**: `frequencyScope = "household_total"` fixes quantity at 1, so dishwashing is not multiplied by the number of occupants.
- **Logged uses**: a logged day replaces the schedule, and logged uses are not multiplied by quantity.
- **Tank-filling guard**:
  - A `water_tank_filling` activity is excluded from totals unless `tankFillRole = "independent_use"`.
  - Excluded litres are reported as `supplyOnlyLitres`.
  - The water drawn from the tank is already counted by the taps, showers and toilets it supplies.
- **Leak test**:
  - Computes a zero-use meter difference in L/hour, plus the monthly volume and cost impact.
  - The user must rule out these overlooked uses first: tank inlet or float valve, toilets, irrigation, appliances and taps.
  - Sources not ruled out are listed in the result and saved in the test notes.
  - A positive result is always phrased as a *possible* leak, never a confirmed one.

## 8. Data quality (`dataQuality.ts`)

Each appliance and water activity is checked against these rules:

| Severity | Rule |
|---|---|
| high | Missing inputs: 0 W, no kWh per cycle, no label kWh, no measured kWh, no flow or litres |
| high | Cycling appliance at full rated power for 12 h or more per day |
| medium | Duty cycle near 100% |
| medium | Preset example wattage |
| medium | Flow rate assumed, not measured, for flow-heavy activities |
| medium | Active but scheduled for 0 hours or 0 uses |
| low | No room assigned |
| low | Standby not set |

The Data quality page ranks issues by severity and by the kWh or litres affected.

## 9. Data source classes and confidence

| Class | Reliability weight | Examples |
|---|---|---|
| `utility_meter` | 1.00 | Meter readings, bill units |
| `appliance_measurement` | 0.90 | Smart plug, sub-meter, isolation test |
| `energy_label` | 0.75 | Annual kWh label, nameplate W |
| `user_recorded_time` | 0.70 | Usage logs |
| `estimated_schedule` | 0.50 | Recurring schedule with user-entered W |
| `historical_forecast` | 0.40 | Pace-based projections |
| `default_assumption` | 0.25 | Preset W, assumed profiles, backfilled days |

`summarizeSourceQuality` returns:

- **reliability %**: the kWh-weighted mean of the weights
- **completeness %**: the share of items with no high-severity issue
- a rating: good, fair or weak

These are heuristic weights for ranking what to improve. They are not statistical confidence intervals.

## 10. Forecasts and targets (`forecasting.ts`, `targets.ts`)

- **Forecast**: uses the meter pace (observed + daily rate × remaining days) when there are at least 2 readings in the cycle. Otherwise it falls back to the inventory or historical averages. The two sources are never summed.
- **Target allowance**: (target − used) ÷ remaining days. For example, 150 − 110 over 10 days gives **4 kWh/day**.
- **Reduction plan**:
  - Cuts only flexible categories. Fridge, freezer, router and CCTV are excluded.
  - No single item is cut by more than 30%.
  - The plan says plainly when the target cannot be reached this way.
- **Dashboard "potential savings"**: cuts the top 3 flexible items by 20% and prices the result with the full tariff. It is a scenario, not a promise.

## 11. Simulator (`simulation.ts`)

What-if scenarios price the whole household bill before and after a change, using the full tariff, so slab cliffs are included. Real inventory changes only when the user chooses **Apply**.
