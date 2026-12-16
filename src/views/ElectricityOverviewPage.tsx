"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Zap,
  Plus,
  Receipt,
  Cpu,
  Gauge,
  AlertTriangle,
  CheckCircle2,
  Sliders,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { UtilityToolStrip } from "@/components/shared/InvestigationUI";
import {
  PageHeader,
  StatCard,
  DataProvenanceBadge,
  EmptyState,
} from "@/components/shared/CommonUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { formatCurrency, formatNumber } from "@/utils/formatters";
import { formatShortDate } from "@/utils/dates";

export function ElectricityOverviewPage() {
  const router = useRouter();
  const { household, derived, tariffVersions, userSettings } =
    useHouseholdData();

  if (!household || !derived) {
    return (
      <EmptyState
        icon={<Zap className="h-8 w-8" />}
        title="No household configured"
        description="Set up a household to view electricity analytics."
        action={
          <Button onClick={() => router.push("/onboarding")}>
            Start Onboarding
          </Button>
        }
      />
    );
  }

  const currency = household.currency;
  const {
    electricityBills,
    electricitySummary,
    electricityForecast,
    electricityReconciliation,
    elecTariffPlanId,
    currentWindow,
  } = derived;

  const latestBill = electricityBills[0];
  const prevBill = electricityBills[1];
  const latestDaily = latestBill
    ? latestBill.consumedUnits / Math.max(1, latestBill.billingDays)
    : 0;
  const prevDaily = prevBill
    ? prevBill.consumedUnits / Math.max(1, prevBill.billingDays)
    : 0;
  const dailyChangePct =
    prevDaily > 0 ? ((latestDaily - prevDaily) / prevDaily) * 100 : 0;

  const forecastBillBreakdown = calculateElectricityBill({
    units: electricityForecast.expectedFinalUnits,
    billingDays: currentWindow.billingDays,
    startDate: currentWindow.startDate,
    endDate: currentWindow.endDate,
    versions: tariffVersions,
    tariffPlanId: elecTariffPlanId,
    includeTaxes: userSettings?.includeElectricitySsclByDefault ?? true,
  });

  const billChartData = [...electricityBills]
    .slice(0, 12)
    .reverse()
    .map((b) => ({
      period: b.billingEndDate.slice(0, 7),
      kWh: Number(b.consumedUnits.toFixed(1)),
      cost: b.currentPeriodTotal,
    }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Electricity Overview"
        subtitle={`${derived.elecAccount?.providerName ?? "CEB / LECO"} · Cycle ${formatShortDate(currentWindow.startDate)} – ${formatShortDate(currentWindow.endDate)}`}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/appliances">
                <Cpu className="h-4 w-4" /> Appliances
              </Link>
            </Button>
            <Button variant="electricity" size="sm" asChild>
              <Link href="/electricity/bills/new">
                <Plus className="h-4 w-4" /> Add Bill
              </Link>
            </Button>
          </>
        }
      />
      <UtilityToolStrip
        links={[
          { href: "/investigate?utility=electricity", label: "Analyze my bill" },
          { href: "/appliances/ranking", label: "Appliance ranking" },
          { href: "/electricity/time-of-day", label: "Time of day" },
          { href: "/rooms", label: "Rooms" },
          { href: "/usage-log", label: "Record usage" },
          { href: "/measure", label: "Measure an appliance" },
          { href: "/forecast", label: "Forecast & target" }
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          tone="electricity"
          title="Estimated Next Bill"
          value={formatCurrency(
            electricityForecast.expectedFinalBillLkr,
            currency,
          )}
          subvalue={`Range: ${formatCurrency(electricityForecast.lowerFinalBillLkr, currency, 0)} – ${formatCurrency(electricityForecast.upperFinalBillLkr, currency, 0)}`}
          icon={<Zap className="h-5 w-5" />}
          badge={<DataProvenanceBadge kind="forecast" />}
        />
        <StatCard
          tone="electricity"
          title="Forecast Final Units"
          value={`${formatNumber(electricityForecast.expectedFinalUnits, 1)} kWh`}
          subvalue={`${electricityForecast.methodLabel} (${electricityForecast.confidence} confidence)`}
          icon={<Gauge className="h-5 w-5" />}
          badge={
            <Badge variant="electricity">
              {forecastBillBreakdown.selectedBandName.split("(")[0].trim()}
            </Badge>
          }
        />
        <StatCard
          title="Modeled Appliance Load"
          value={`${formatNumber(electricitySummary.totalPeriodKwh, 1)} kWh`}
          subvalue={`Running: ${formatNumber(electricitySummary.totalRunningKwh, 1)} · Standby: ${formatNumber(electricitySummary.totalStandbyKwh, 1)} kWh`}
          icon={<Cpu className="h-5 w-5" />}
          badge={<DataProvenanceBadge kind="estimated" />}
          onClick={() => router.push("/appliances")}
        />
        <StatCard
          title="Last Official Bill"
          value={
            latestBill
              ? formatCurrency(latestBill.currentPeriodTotal, currency)
              : "No bills"
          }
          subvalue={
            latestBill
              ? `${latestBill.consumedUnits} kWh (${latestBill.billingDays}d) · ${prevBill ? `${dailyChangePct >= 0 ? "+" : ""}${dailyChangePct.toFixed(1)}%/day vs prior` : "Baseline"}`
              : "Record your first CEB/LECO bill"
          }
          icon={<Receipt className="h-5 w-5" />}
          badge={
            latestBill ? (
              <DataProvenanceBadge kind={latestBill.origin} />
            ) : undefined
          }
          onClick={() => router.push("/electricity/bills")}
        />
      </div>

      {/* Block Breakdown + Reconciliation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Projected Tariff Block Breakdown</CardTitle>
                <CardDescription>
                  {forecastBillBreakdown.tariffVersionLabel}
                </CardDescription>
              </div>
              <DataProvenanceBadge
                kind={
                  forecastBillBreakdown.verificationStatus === "verified"
                    ? "verified"
                    : "illustrative"
                }
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-xl border overflow-hidden">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="text-left py-2 px-3 font-medium">Block</th>
                    <th className="text-right py-2 px-3 font-medium">Units</th>
                    <th className="text-right py-2 px-3 font-medium">Rate</th>
                    <th className="text-right py-2 px-3 font-medium">Charge</th>
                  </tr>
                </thead>
                <tbody>
                  {forecastBillBreakdown.blocks.map((blk, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-2 px-3">{blk.label}</td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {blk.unitsInBlock.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatCurrency(blk.ratePerUnit, currency)}
                      </td>
                      <td className="py-2 px-3 text-right font-medium tabular-nums">
                        {formatCurrency(blk.charge, currency)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t bg-muted/30">
                    <td colSpan={3} className="py-2 px-3 font-medium">
                      Fixed Charge
                    </td>
                    <td className="py-2 px-3 text-right font-medium tabular-nums">
                      {formatCurrency(
                        forecastBillBreakdown.fixedCharge,
                        currency,
                      )}
                    </td>
                  </tr>
                  {forecastBillBreakdown.taxesAndLevies > 0 && (
                    <tr className="border-t bg-muted/30">
                      <td colSpan={3} className="py-2 px-3 font-medium">
                        SSCL (2.5%)
                      </td>
                      <td className="py-2 px-3 text-right font-medium tabular-nums">
                        {formatCurrency(
                          forecastBillBreakdown.taxesAndLevies,
                          currency,
                        )}
                      </td>
                    </tr>
                  )}
                  <tr className="border-t bg-emerald-50/50 dark:bg-emerald-950/30 font-bold">
                    <td colSpan={3} className="py-2.5 px-3">
                      Projected Total Payable
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatCurrency(
                        forecastBillBreakdown.totalBill,
                        currency,
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Marginal rate at current usage:{" "}
              <strong>
                {formatCurrency(
                  forecastBillBreakdown.marginalRatePerKwh,
                  currency,
                )}
                /kWh
              </strong>
              . Crossing 60 or 180 kWh changes earlier block rates too - check
              the{" "}
              <Link href="/simulator" className="text-primary underline">
                What-If Simulator
              </Link>
              .
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Meter vs Appliance Reconciliation</CardTitle>
            <CardDescription>
              Comparing actual bill (
              {formatShortDate(electricityReconciliation.periodStart)} –{" "}
              {formatShortDate(electricityReconciliation.periodEnd)}) with your
              appliance inventory
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[11px] text-muted-foreground">
                  Actual Billed
                </p>
                <p className="text-base font-bold tabular-nums mt-0.5">
                  {formatNumber(electricityReconciliation.actualUnits, 1)} kWh
                </p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[11px] text-muted-foreground">Modeled</p>
                <p className="text-base font-bold tabular-nums mt-0.5">
                  {formatNumber(electricityReconciliation.estimatedUnits, 1)}{" "}
                  kWh
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-3">
                <p className="text-[11px] text-muted-foreground">Unexplained</p>
                <p className="text-base font-bold tabular-nums mt-0.5 text-amber-700 dark:text-amber-300">
                  {electricityReconciliation.unexplainedUnits >= 0 ? "+" : ""}
                  {formatNumber(
                    electricityReconciliation.unexplainedUnits,
                    1,
                  )}{" "}
                  kWh
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs sm:text-sm rounded-xl border p-3">
              {electricityReconciliation.status === "matched" ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1.5">
                <p className="font-medium">
                  {electricityReconciliation.explanation}
                </p>
                {electricityReconciliation.possibleFactors.length > 0 && (
                  <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-0.5">
                    {electricityReconciliation.possibleFactors.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/appliances/new">Add Missing Appliance</Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href="/simulator">
                  <Sliders className="h-4 w-4" /> Simulate Reductions
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Historical Consumption Trend & Top Appliances */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Electricity Trend (kWh)</CardTitle>
            <CardDescription>
              Actual recorded monthly billing periods
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {billChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={billChartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="kWh"
                    fill="#f59e0b"
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                No historical bills recorded yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Top Electrical Appliances</CardTitle>
                <CardDescription>
                  Ranked by cycle kWh & allocated energy cost
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/appliances">View All</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {electricitySummary.items.slice(0, 5).map((item) => (
              <Link
                key={item.applianceId}
                href={`/appliances/${item.applianceId}`}
                className="flex items-center justify-between gap-3 rounded-xl border p-3 hover:bg-muted/50 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatNumber(item.totalPeriodKwh, 1)} kWh ·{" "}
                    {item.sharePercent.toFixed(1)}% share
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold tabular-nums">
                    {formatCurrency(item.allocatedEnergyCost, currency)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">allocated</p>
                </div>
              </Link>
            ))}
            {electricitySummary.items.length === 0 && (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No active appliances added yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
