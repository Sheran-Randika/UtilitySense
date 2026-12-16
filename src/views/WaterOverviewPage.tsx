"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Droplets,
  Plus,
  Receipt,
  Waves,
  Gauge,
  AlertCircle,
  CheckCircle2,
  AlertTriangle
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from "recharts";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { UtilityToolStrip } from "@/components/shared/InvestigationUI";
import { PageHeader, StatCard, DataProvenanceBadge, EmptyState } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { calculateWaterBill } from "@/engines/waterTariff";
import { formatCurrency, formatLitres, formatNumber } from "@/utils/formatters";
import { formatShortDate } from "@/utils/dates";

export function WaterOverviewPage() {
  const router = useRouter();
  const { household, derived, tariffVersions, userSettings } = useHouseholdData();

  if (!household || !derived) {
    return (
      <EmptyState
        icon={<Droplets className="h-8 w-8" />}
        title="No household configured"
        description="Set up a household to view water analytics."
        action={<Button onClick={() => router.push("/onboarding")}>Start Onboarding</Button>}
      />
    );
  }

  const currency = household.currency;
  const {
    waterBills,
    waterSummary,
    waterForecast,
    waterReconciliation,
    waterTariffPlanId,
    waterAccount,
    currentWindow
  } = derived;

  const latestBill = waterBills[0];
  const forecastBreakdown = calculateWaterBill({
    unitsM3: waterForecast.expectedFinalUnits,
    billingDays: currentWindow.billingDays,
    startDate: currentWindow.startDate,
    endDate: currentWindow.endDate,
    versions: tariffVersions,
    tariffPlanId: waterTariffPlanId,
    includeVat: userSettings?.includeWaterVatByDefault ?? true,
    seweragePercent: waterAccount?.hasSewerageConnection
      ? userSettings?.defaultSeweragePercent ?? 0
      : 0
  });

  const billChartData = [...waterBills]
    .slice(0, 12)
    .reverse()
    .map((b) => ({
      period: b.billingEndDate.slice(0, 7),
      m3: Number(b.consumedUnits.toFixed(2)),
      cost: b.currentPeriodTotal
    }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Water Overview"
        subtitle={`${waterAccount?.providerName ?? "NWSDB"} · Cycle ${formatShortDate(currentWindow.startDate)} – ${formatShortDate(currentWindow.endDate)}`}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/leak-detection">
                <AlertCircle className="h-4 w-4" /> Leak Check
              </Link>
            </Button>
            <Button variant="water" size="sm" asChild>
              <Link href="/water/bills/new">
                <Plus className="h-4 w-4" /> Add Bill
              </Link>
            </Button>
          </>
        }
      />
      <UtilityToolStrip
        links={[
          { href: "/investigate?utility=water", label: "Analyze my bill" },
          { href: "/water-activities", label: "Activities" },
          { href: "/measure?tab=water", label: "Measure tap flow" },
          { href: "/usage-log", label: "Record usage" },
          { href: "/leak-detection", label: "Leak test" },
          { href: "/forecast", label: "Forecast & target" }
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          tone="water"
          title="Estimated Next Water Bill"
          value={formatCurrency(waterForecast.expectedFinalBillLkr, currency)}
          subvalue={`Range: ${formatCurrency(waterForecast.lowerFinalBillLkr, currency, 0)} – ${formatCurrency(waterForecast.upperFinalBillLkr, currency, 0)}`}
          icon={<Droplets className="h-5 w-5" />}
          badge={<DataProvenanceBadge kind="forecast" />}
        />
        <StatCard
          tone="water"
          title="Forecast Final Volume"
          value={`${formatNumber(waterForecast.expectedFinalUnits, 2)} m³`}
          subvalue={`${formatLitres(waterForecast.expectedFinalUnits * 1000)}`}
          icon={<Gauge className="h-5 w-5" />}
          badge={<span className="text-xs text-muted-foreground">{waterForecast.methodLabel}</span>}
        />
        <StatCard
          title="Per-Member Daily Use"
          value={`${formatNumber(waterSummary.litresPerOccupantPerDay, 0)} L/person/day`}
          subvalue={`${formatNumber(waterSummary.dailyAverageLitres, 0)} L/day total across ${household.occupantsCount} members`}
          icon={<Waves className="h-5 w-5" />}
          badge={<DataProvenanceBadge kind="estimated" />}
          onClick={() => router.push("/water-activities")}
        />
        <StatCard
          title="Last Official Water Bill"
          value={latestBill ? formatCurrency(latestBill.currentPeriodTotal, currency) : "No bills"}
          subvalue={
            latestBill
              ? `${latestBill.consumedUnits} m³ (${formatNumber(latestBill.consumedUnits * 1000, 0)} L)`
              : "Record your first NWSDB bill"
          }
          icon={<Receipt className="h-5 w-5" />}
          badge={latestBill ? <DataProvenanceBadge kind={latestBill.origin} /> : undefined}
          onClick={() => router.push("/water/bills")}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Projected NWSDB Tariff Breakdown</CardTitle>
                <CardDescription>{forecastBreakdown.tariffVersionLabel}</CardDescription>
              </div>
              <DataProvenanceBadge kind={forecastBreakdown.verificationStatus === "verified" ? "verified" : "illustrative"} />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-xl border overflow-hidden">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="text-left py-2 px-3 font-medium">Block</th>
                    <th className="text-right py-2 px-3 font-medium">m³</th>
                    <th className="text-right py-2 px-3 font-medium">Rate</th>
                    <th className="text-right py-2 px-3 font-medium">Charge</th>
                  </tr>
                </thead>
                <tbody>
                  {forecastBreakdown.blocks.map((blk, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-2 px-3">{blk.label}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{blk.unitsInBlock.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{formatCurrency(blk.ratePerUnit, currency)}</td>
                      <td className="py-2 px-3 text-right font-medium tabular-nums">
                        {formatCurrency(blk.charge, currency)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t bg-muted/30">
                    <td colSpan={3} className="py-2 px-3 font-medium">Monthly Service Charge</td>
                    <td className="py-2 px-3 text-right font-medium tabular-nums">
                      {formatCurrency(forecastBreakdown.serviceCharge, currency)}
                    </td>
                  </tr>
                  {forecastBreakdown.vatAmount > 0 && (
                    <tr className="border-t bg-muted/30">
                      <td colSpan={3} className="py-2 px-3 font-medium">VAT (18%, SSCL exempt)</td>
                      <td className="py-2 px-3 text-right font-medium tabular-nums">
                        {formatCurrency(forecastBreakdown.vatAmount, currency)}
                      </td>
                    </tr>
                  )}
                  <tr className="border-t bg-sky-50/50 dark:bg-sky-950/30 font-bold">
                    <td colSpan={3} className="py-2.5 px-3">Projected Total Payable</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatCurrency(forecastBreakdown.totalBill, currency)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Prompt payment within 14 days saves 1.5% (~{formatCurrency(forecastBreakdown.promptPaymentDiscountPreview, currency)}). Late payment after 30 days incurs 2.5% monthly surcharge.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Water Meter vs Activity Reconciliation</CardTitle>
            <CardDescription>
              Period {formatShortDate(waterReconciliation.periodStart)} – {formatShortDate(waterReconciliation.periodEnd)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[11px] text-muted-foreground">Actual Billed</p>
                <p className="text-base font-bold tabular-nums mt-0.5">
                  {formatNumber(waterReconciliation.actualUnits, 2)} m³
                </p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[11px] text-muted-foreground">Modeled</p>
                <p className="text-base font-bold tabular-nums mt-0.5">
                  {formatNumber(waterReconciliation.estimatedUnits, 2)} m³
                </p>
              </div>
              <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 p-3">
                <p className="text-[11px] text-muted-foreground">Variance</p>
                <p className="text-base font-bold tabular-nums mt-0.5 text-sky-700 dark:text-sky-300">
                  {waterReconciliation.unexplainedUnits >= 0 ? "+" : ""}
                  {formatNumber(waterReconciliation.unexplainedUnits, 2)} m³
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs sm:text-sm rounded-xl border p-3">
              {waterReconciliation.status === "matched" ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1.5">
                <p className="font-medium">{waterReconciliation.explanation}</p>
                {waterReconciliation.possibleFactors.length > 0 && (
                  <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-0.5">
                    {waterReconciliation.possibleFactors.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/water-activities">Calibrate Flow Rates</Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href="/leak-detection">Run Leak Test</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Water Usage Trend (m³)</CardTitle>
            <CardDescription>1 cubic metre (m³) = 1,000 litres</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {billChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={billChartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="m3" fill="#0ea5e9" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                No historical water bills yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Water Usage Breakdown</CardTitle>
                <CardDescription>Ranked by monthly volume & share</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/water-activities">Manage</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {waterSummary.items.slice(0, 5).map((item) => (
              <Link
                key={item.activityId}
                href={`/water-activities/${item.activityId}/edit`}
                className="flex items-center justify-between gap-3 rounded-xl border p-3 hover:bg-muted/50 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatLitres(item.totalLitres)} · {item.sharePercent.toFixed(1)}% share
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold tabular-nums">
                    {formatCurrency(item.allocatedCost, currency)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">allocated</p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
