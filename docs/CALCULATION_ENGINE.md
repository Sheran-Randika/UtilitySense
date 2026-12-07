# Calculation Engine Methodology

All engines live in `src/engines/` as pure TypeScript functions operating on full precision floating-point intermediates (rounding only at currency display/settlement boundaries).

## 1. Electrical Appliance Consumption (`electricityConsumption.ts`)

Aligned with **Virginia Cooperative Extension Publication 2901-9014**:

- **Rated Wattage × Hours**:
  $$\text{Running kWh} = \frac{\text{Quantity} \times \text{Wattage (W)} \times \text{Daily Hours} \times \text{Active Days}}{1000}$$
- **Duty Cycle Mode** (e.g., refrigerators cycling 1/3 of plugged-in hours):
  $$\text{Running kWh} = \frac{\text{Quantity} \times \text{Wattage (W)} \times \text{Daily Hours} \times \text{Duty Cycle } (0..1) \times \text{Active Days}}{1000}$$
  Duty cycle is _never_ applied when `rated_hours` or `measured_average` is selected so users do not double-count compressor cycling.
- **Per-Cycle Mode** (washing machines, kettles): $\text{Quantity} \times \text{kWh/cycle} \times \text{Cycles in period}$.
- **Annual Energy Label Mode**: $\text{Quantity} \times \text{Annual Label kWh} \times (\text{Billing Days} \div 365)$.
- **Standby Power**: Computed strictly on non-operating hours (`24 - dailyOperatingHours`) so standby and active loads never overlap.
- **Historical Preservation**: Effective-dated `ApplianceHistory` and finalized `ConsumptionSnapshot` records preserve past wattage and schedule assumptions when an appliance is edited today.

## 2. Water Consumption & Flow Calibration (`waterConsumption.ts`)

Aligned with **US EPA WaterSense** conventions ($1\text{ m}^3 = 1{,}000\text{ litres}$):

- **Flow-Based**: $\text{Litres} = \text{L/min} \times \text{Minutes/use} \times \text{Uses/day} \times \text{Quantity} \times \text{Active Days}$
- **Volume-Based**: $\text{Litres} = \text{Litres/use} \times \text{Uses/day} \times \text{Quantity} \times \text{Active Days}$
- **Anti-Double-Count Guard**: `frequencyScope = "household_total"` fixes effective quantity to `1` so household-level uses (dishwashing, laundry, cooking) are never multiplied by occupant count.
- **Flow Calibration**: $\text{L/min} = (\text{Container Volume (L)} \times 60) \div \text{Fill Time (s)}$

## 3. Reconciliation, Forecasting & Insights

- **Reconciliation**: Compares actual meter/bill units vs modeled inventory units over the exact same `[periodStart, periodEnd]` window (`Unexplained = Actual - Estimated`; `Coverage % = Estimated ÷ Actual × 100`). Unexplained variances list benign hypotheses (missing devices, hours, standby, tap flows) and never assert theft or confirmed leaks.
- **Forecasting**: Uses meter-based pace (`Observed + DailyRate × RemainingDays`) whenever $\ge 2$ readings exist in the current cycle, or falls back to inventory / historical averages - never summing both. Lower/upper bounds are transparent +/- variance scenarios, not statistical confidence intervals.
- **Insights**: Normalizes bills by billing days (`units / billingDays`) and separates volume changes from cycle length, slab crossings (`60` and `180 kWh`), fixed charges, and carried-forward arrears.
