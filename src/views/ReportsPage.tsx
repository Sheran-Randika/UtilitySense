"use client";

import { Download, Printer, FileJson, FileSpreadsheet } from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { PageHeader, EmptyState, notify } from "@/components/shared/CommonUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatNumber } from "@/utils/formatters";
import { formatShortDate, todayIso } from "@/utils/dates";

function downloadBlob(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const { household, derived, tariffVersions } = useHouseholdData();

  if (!household || !derived) {
    return (
      <EmptyState
        icon={<Download className="h-8 w-8" />}
        title="No household data to report"
        description="Set up a household to generate CSV, JSON, and printable PDF-style reports."
      />
    );
  }

  const currency = household.currency;
  const {
    electricityBills,
    waterBills,
    electricitySummary,
    waterSummary,
    electricityForecast,
    waterForecast,
    electricityReconciliation,
    waterReconciliation,
    elecTariffPlanId,
    waterTariffPlanId,
  } = derived;

  const activeElecVer = tariffVersions.find(
    (v) => v.tariffPlanId === elecTariffPlanId && !v.expiryDate,
  );
  const activeWaterVer = tariffVersions.find(
    (v) => v.tariffPlanId === waterTariffPlanId && !v.expiryDate,
  );

  const exportCsv = () => {
    const headers = [
      "Utility",
      "Start Date",
      "End Date",
      "Days",
      "Provider",
      "Consumed Units",
      "Unit",
      "Usage/Energy Charge",
      "Fixed/Service Charge",
      "Taxes",
      "Current Period Total",
      "Arrears",
      "Total Payable",
      "Paid Amount",
      "Status",
      "Origin",
    ];
    const rows = [...electricityBills, ...waterBills]
      .sort((a, b) => b.billingEndDate.localeCompare(a.billingEndDate))
      .map((b) => [
        b.utilityType,
        b.billingStartDate,
        b.billingEndDate,
        b.billingDays,
        `"${b.providerName.replace(/"/g, '""')}"`,
        b.consumedUnits,
        b.utilityType === "electricity" ? "kWh" : "m3",
        b.energyOrUsageCharge,
        b.fixedOrServiceCharge,
        b.taxesAndLevies,
        b.currentPeriodTotal,
        b.previousOutstandingBalance,
        b.totalPayable,
        b.paidAmount,
        b.paymentStatus,
        b.origin,
      ]);

    const meta = [
      `# UtilitySense Report - ${household.name} - Generated ${todayIso()}`,
      `# Electricity Tariff: ${activeElecVer?.versionLabel ?? "Custom"}`,
      `# Water Tariff: ${activeWaterVer?.versionLabel ?? "Custom"}`,
    ];
    const csv = [
      ...meta,
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\n");
    downloadBlob(
      csv,
      `utilitysense-report-${todayIso()}.csv`,
      "text/csv;charset=utf-8",
    );
    notify("CSV Report downloaded");
  };

  const exportJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      household: {
        name: household.name,
        occupantsCount: household.occupantsCount,
        currency: household.currency,
        timezone: household.timezone,
      },
      assumptions: {
        electricityTariff: activeElecVer?.versionLabel,
        electricityTariffSource: activeElecVer?.sourceUrl,
        waterTariff: activeWaterVer?.versionLabel,
        waterTariffSource: activeWaterVer?.sourceUrl,
        forecastMethods: {
          electricity: electricityForecast.methodLabel,
          water: waterForecast.methodLabel,
        },
      },
      forecasts: { electricityForecast, waterForecast },
      reconciliation: { electricityReconciliation, waterReconciliation },
      applianceRanking: electricitySummary.items,
      waterActivityRanking: waterSummary.items,
      bills: [...electricityBills, ...waterBills],
    };
    downloadBlob(
      JSON.stringify(payload, null, 2),
      `utilitysense-report-${todayIso()}.json`,
      "application/json",
    );
    notify("JSON Report downloaded");
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div className="no-print">
        <PageHeader
          title="Reports & Printable Summary"
          subtitle="Export structured CSV/JSON files or print a clean PDF-ready household utility report with tariff assumptions."
          actions={
            <>
              <Button variant="outline" size="sm" onClick={exportCsv}>
                <FileSpreadsheet className="h-4 w-4" /> Export CSV
              </Button>
              <Button variant="outline" size="sm" onClick={exportJson}>
                <FileJson className="h-4 w-4" /> Export JSON
              </Button>
              <Button size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print / Save PDF
              </Button>
            </>
          }
        />
      </div>

      {/* Printable Report Sheet */}
      <Card className="print-break-inside-avoid">
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="text-xl">
                UtilitySense Household Utility Report
              </CardTitle>
              <CardDescription>
                {household.name} · {household.occupantsCount} occupants ·
                Generated {formatShortDate(todayIso())}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5 space-y-6">
          {/* Executive Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">
                Est. Next Electricity
              </p>
              <p className="text-base font-bold tabular-nums mt-0.5">
                {formatCurrency(
                  electricityForecast.expectedFinalBillLkr,
                  currency,
                )}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {formatNumber(electricityForecast.expectedFinalUnits, 1)} kWh
              </p>
            </div>
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">Est. Next Water</p>
              <p className="text-base font-bold tabular-nums mt-0.5">
                {formatCurrency(waterForecast.expectedFinalBillLkr, currency)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {formatNumber(waterForecast.expectedFinalUnits, 2)} m³
              </p>
            </div>
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">Elec Explained</p>
              <p className="text-base font-bold tabular-nums mt-0.5">
                {electricityReconciliation.coveragePercent.toFixed(0)}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                Diff:{" "}
                {formatNumber(electricityReconciliation.unexplainedUnits, 1)}{" "}
                kWh
              </p>
            </div>
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">Water Explained</p>
              <p className="text-base font-bold tabular-nums mt-0.5">
                {waterReconciliation.coveragePercent.toFixed(0)}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                Diff: {formatNumber(waterReconciliation.unexplainedUnits, 2)} m³
              </p>
            </div>
          </div>

          {/* Appliance Ranking Table */}
          <div>
            <h3 className="font-semibold text-sm mb-2">
              Top Electrical Appliances (30-Day Estimate)
            </h3>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-xs">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="text-left py-2 px-3">Appliance</th>
                    <th className="text-right py-2 px-3">kWh / 30d</th>
                    <th className="text-right py-2 px-3">Share %</th>
                    <th className="text-right py-2 px-3">
                      Allocated Energy Cost
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {electricitySummary.items.slice(0, 10).map((item) => (
                    <tr key={item.applianceId} className="border-t">
                      <td className="py-1.5 px-3 font-medium">{item.name}</td>
                      <td className="py-1.5 px-3 text-right tabular-nums">
                        {formatNumber(item.monthly30DayKwh, 1)}
                      </td>
                      <td className="py-1.5 px-3 text-right tabular-nums">
                        {item.sharePercent.toFixed(1)}%
                      </td>
                      <td className="py-1.5 px-3 text-right tabular-nums">
                        {formatCurrency(item.allocatedEnergyCost, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Calculation Assumptions & Tariff Versions */}
          <div className="rounded-xl bg-muted/40 p-4 text-xs space-y-1.5">
            <p className="font-semibold text-sm">
              Calculation Assumptions & Tariff Sources
            </p>
            <p>
              <strong>Electricity Tariff:</strong>{" "}
              {activeElecVer?.versionLabel ?? "Default"} -{" "}
              {activeElecVer?.sourceCitation ?? "Configured schedule"}
            </p>
            <p>
              <strong>Water Tariff:</strong>{" "}
              {activeWaterVer?.versionLabel ?? "Default"} -{" "}
              {activeWaterVer?.sourceCitation ?? "Configured schedule"}
            </p>
            <p>
              <strong>Forecasting:</strong> Electricity uses{" "}
              {electricityForecast.methodLabel}; Water uses{" "}
              {waterForecast.methodLabel}. Scenario bounds represent simple +/-
              variance estimates, not statistical confidence intervals.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
