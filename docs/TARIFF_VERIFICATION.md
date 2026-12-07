# Sri Lankan Utility Tariff Verification Log

Verified on **2026-12-02** directly against official Sri Lankan regulatory sources and calculators.

---

## 1. Electricity Tariffs (CEB / EDL & LECO - Regulated by PUCSL)

### Verified Sources

- PUCSL End-User Tariff Decisions Archive: `https://www.pucsl.gov.lk/end-user-tariff-decisions/`
- PUCSL Official Domestic Electricity Bill Calculator (`js/calculator.js`): `https://www.pucsl.gov.lk/calculator/`
- PUCSL May 2026 Decision & Annex-2: `https://www.pucsl.gov.lk/wp-content/uploads/2026/05/Full-Final_Decision-on-Electricity-Tariffs-May-2026.pdf` & `Annex-2-Approved-Tariff-Tabel_May-2026.pdf`
- PUCSL July 2026 Decision (rates maintained): `https://www.pucsl.gov.lk/wp-content/uploads/2026/07/Full-Decision-on-Electricity-Tariffs-July-2026.pdf`
- PUCSL November 2026 Decision (rates maintained for Q4 2026): `https://www.pucsl.gov.lk/wp-content/uploads/2026/11/Full-Decision-on-Electricity-Tariffs-November-2026-1.pdf`

### Active Domestic Tariff Schedule (Effective 11 May 2026 – Present)

Applies uniformly to **CEB / EDL** and **LECO** domestic consumers over a 30-day cycle (prorated via `Math.floor(StandardLimit * BillingDays / 30)` per PUCSL's official `calculator.js`):

1. **Consumption 0–60 kWh / month (Low Users)**:
   - Block 1 (`0–30 kWh`): **Rs. 5.00/kWh** | Fixed Charge: **Rs. 80.00/month**
   - Block 2 (`31–60 kWh`): **Rs. 9.00/kWh** | Fixed Charge: **Rs. 210.00/month**
2. **Consumption 61–180 kWh / month**:
   - Block 1 (`0–60 kWh`): **Rs. 14.00/kWh** | Fixed Charge: Rs. 0.00
   - Block 2 (`61–90 kWh`): **Rs. 20.00/kWh** | Fixed Charge: **Rs. 400.00/month**
   - Block 3 (`91–120 kWh`): **Rs. 28.00/kWh** | Fixed Charge: **Rs. 1,000.00/month**
   - Block 4 (`121–180 kWh`): **Rs. 44.00/kWh** | Fixed Charge: **Rs. 1,500.00/month**
3. **Consumption > 180 kWh / month**:
   - Block 1 (`0–180 kWh` flat): **Rs. 32.50/kWh**
   - Block 2 (`> 180 kWh`): **Rs. 100.00/kWh** | Fixed Charge: **Rs. 2,500.00/month**
4. **Domestic Time-of-Use (D-ToU)**:
   - Peak (`18:30–22:30`): Rs. 106.00/kWh | Day (`05:30–18:30`): Rs. 47.00/kWh | Off-Peak (`22:30–05:30`): Rs. 33.00/kWh | Fixed: Rs. 2,500.00/month
5. **LECO Optional Pre-paid Domestic**:
   - `0–90 kWh`: Rs. 17.00/kWh | `> 90 kWh`: Rs. 93.00/kWh
6. **Taxes / Levies**:
   - PUCSL's web calculator displays Energy Charge + Fixed Charge before retail taxes; CEB/LECO retail bills apply **2.5% SSCL** (Social Security Contribution Levy). UtilitySense includes a toggleable 2.5% SSCL rule so users can inspect both pre-tax PUCSL calculator figures and retail totals.
7. **Historical Versions Included**:
   - `2026-04-01 – 2026-05-10`, `2025-06-12 – 2026-03-31` (Jun/Oct 2025), and `2025-01-18 – 2025-06-11`.
   - Billing cycles spanning an effective date boundary are automatically split into day-proportional sub-periods.

---

## 2. Water Tariffs (NWSDB)

### Verified Sources

- NWSDB Customer Services & Bill Calculator: `https://www.waterboard.lk/existing-customer/` & `https://ebis.waterboard.lk/DirectPay/#/BillCalculator`
- Gazette Extraordinary No. **2398/19** (Effective **21 August 2024 – Present**) & Gazette Extraordinary No. **2343/28** (Effective **1 August 2023 – 20 August 2024**).

### Active Domestic Tariff (Gazette 2398/19 - Non-Samurdhi)

- `0–5 m³`: Rs. 50/m³ (Service Rs. 300)
- `6–10 m³`: Rs. 70/m³ (Service Rs. 300)
- `11–15 m³`: Rs. 90/m³ (Service Rs. 300)
- `16–20 m³`: Rs. 100/m³ (Service Rs. 400)
- `21–25 m³`: Rs. 120/m³ (Service Rs. 500)
- `26–30 m³`: Rs. 150/m³ (Service Rs. 600)
- `31–40 m³`: Rs. 170/m³ (Service Rs. 1,500)
- `41–50 m³`: Rs. 195/m³ (Service Rs. 3,000)
- `51–75 m³`: Rs. 225/m³ (Service Rs. 3,500)
- `76–100 m³`: Rs. 250/m³ (Service Rs. 4,000)
- `>100 m³`: Rs. 280/m³ (Service Rs. 4,500)

### Verified Calculation Rules & Observed API Discrepancy

- **Proration**: Verified via direct calls to `https://ebis.waterboard.lk/api_nwsdb/bill/BillCalculator` (`NoOfDays: 35` and `NoOfDays: 25`): NWSDB scales both block widths AND the monthly service charge proportionally (`billingDays / 30`).
- **Taxes**: Supply of water is **exempt from SSCL**; **18% VAT** applies on `(Usage Charge + Service Charge + Sewerage)`.
- **Transparency Note**: During live verification on `2026-12-02`, the `ebis.waterboard.lk/api_nwsdb/bill/BillCalculator` endpoint still calculated unit rates using Gazette 2343/28 (`60/80/100/110...`) while Gazette 2398/19 (`50/70/90/100...`) is the published revision. Both tariff versions are pre-loaded in UtilitySense and editable under **Tariff Management**.
