"use client";

import { HelpCircle, ExternalLink, BookOpen } from "lucide-react";
import { PageHeader } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function HelpMethodologyPage() {
  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageHeader
        title="Help & Calculation Methodology"
        subtitle="Full transparency into electricity, water, tariff, forecasting, reconciliation, and leak formulas."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-emerald-600" />
            1. Appliance Electricity Consumption Formulas
          </CardTitle>
          <CardDescription>
            Aligned with Virginia Cooperative Extension Publication 2901-9014.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs sm:text-sm space-y-2 text-muted-foreground">
          <p>
            <strong className="text-foreground">Basic Rated Hours:</strong>{" "}
            <code>kWh = Quantity × Wattage × Daily Hours × Active Days ÷ 1000</code>
          </p>
          <p>
            <strong className="text-foreground">Duty Cycle Mode (e.g. Refrigerators):</strong>{" "}
            <code>Running kWh = Quantity × Wattage × Plugged Hours × Duty Cycle (0..1) × Active Days ÷ 1000</code>. Duty cycle is never applied twice if you select Measured Average Power or Effective Full-Power Hours.
          </p>
          <p>
            <strong className="text-foreground">Standby Energy:</strong> Computed separately using{" "}
            <code>24 − Daily Operating Hours</code> on active days (plus optional off-day standby), ensuring zero double-counting.
          </p>
          <p>
            <strong className="text-foreground">Annual Energy Label:</strong>{" "}
            <code>Estimated kWh = Quantity × Annual Label kWh × Billing Days ÷ 365</code>
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. PUCSL Electricity Tariff Rules (Verified 2026)</CardTitle>
        </CardHeader>
        <CardContent className="text-xs sm:text-sm space-y-2 text-muted-foreground">
          <p>
            Under PUCSL Domestic Category D-1 (effective 11 May 2026, unchanged through July & November 2026 PUCSL decisions):
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Block limits are prorated by <code>Math.floor(StandardLimit × BillingDays ÷ 30)</code>.</li>
            <li>Consumption ≤ prorated 60 kWh uses Low-User rates (0–30 @ Rs. 5.00 + Rs. 80 fixed; 31–60 @ Rs. 9.00 + Rs. 210 fixed).</li>
            <li>Consumption between 61 and 180 prorated kWh shifts the first 60 kWh to Rs. 14.00/kWh, 61–90 @ Rs. 20.00 (Rs. 400 fixed), 91–120 @ Rs. 28.00 (Rs. 1,000 fixed), and 121–180 @ Rs. 44.00 (Rs. 1,500 fixed).</li>
            <li>Crossing 180 prorated kWh charges the first 180 kWh at Rs. 32.50/kWh, units above 180 at Rs. 100.00/kWh, and Fixed Charge Rs. 2,500.</li>
            <li>Cross-revision billing cycles automatically split into day-proportional sub-periods across effective dates.</li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. NWSDB Water Calculation & Leak Assistant</CardTitle>
        </CardHeader>
        <CardContent className="text-xs sm:text-sm space-y-2 text-muted-foreground">
          <p>
            <strong className="text-foreground">Unit Conversion:</strong> 1 cubic metre (m³) = 1,000 litres.
          </p>
          <p>
            <strong className="text-foreground">Flow Calibration:</strong>{" "}
            <code>Flow Rate (L/min) = Container Litres × 60 ÷ Fill Seconds</code>.
          </p>
          <p>
            <strong className="text-foreground">NWSDB Tariffs:</strong> Gazette Extraordinary No. 2398/19 (effective Aug 21, 2024) progressive blocks + monthly service charge scaled by <code>Billing Days ÷ 30</code> + 18% VAT (water supply is SSCL-exempt).
          </p>
          <p>
            <strong className="text-foreground">Leak Detection Check:</strong>{" "}
            <code>Litres/hour = (End m³ − Start m³) × 1000 ÷ Test Hours</code>. Flagged movement is an estimate and must be inspected before confirming a plumbing fault.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-emerald-600" />
            4. Verified Official Reference Sources
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs sm:text-sm space-y-1.5">
          {[
            { label: "PUCSL End-User Tariff Decisions", url: "https://www.pucsl.gov.lk/end-user-tariff-decisions/" },
            { label: "PUCSL Official Domestic Electricity Bill Calculator", url: "https://www.pucsl.gov.lk/calculator/" },
            { label: "LECO Official Portal", url: "https://www.leco.lk/" },
            { label: "NWSDB Customer Services & Calculator", url: "https://www.waterboard.lk/existing-customer/" },
            { label: "Sri Lanka Government Gazettes", url: "https://documents.gov.lk/" },
            { label: "Virginia Tech Ext. 2901-9014 (Appliance Energy)", url: "https://www.pubs.ext.vt.edu/2901/2901-9014/2901-9014.html" },
            { label: "US EPA WaterSense Leak & Fixture Guide", url: "https://www.epa.gov/watersense" }
          ].map((src) => (
            <div key={src.url}>
              <a
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                {src.label} <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
