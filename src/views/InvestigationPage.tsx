"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Droplets,
  HelpCircle,
  Lightbulb,
  Plug,
  Save,
  Search,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import {
  EmptyState,
  PageHeader,
  SkeletonCard,
  notify,
} from "@/components/shared/CommonUI";
import {
  CATEGORY_LABEL,
  DonutBreakdown,
  ELECTRICITY_COLOR,
  EvidenceBadge,
  Explain,
  HBarRanking,
  QualityBadge,
  ShareBar,
  SourceBadge,
  WATER_COLOR,
} from "@/components/shared/InvestigationUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label, SelectNative } from "@/components/ui/input";
import {
  investigateElectricityBill,
  investigateWaterBill,
  ElectricityInvestigationReport,
  WaterInvestigationReport,
} from "@/engines/billInvestigation";
import { RootCauseResult } from "@/engines/rootCause";
import { TIME_BANDS } from "@/engines/schedule";
import { db } from "@/database/db";
import { formatCurrency, formatNumber, generateId } from "@/utils/formatters";
import { formatShortDate, nowIso } from "@/utils/dates";
import { Bill, CurrencyCode, UtilityType } from "@/types/models";
import { cn } from "@/lib/utils";

export function InvestigationPage() {
  const router = useRouter();
  const params = useSearchParams();
  const utility: UtilityType =
    params.get("utility") === "water" ? "water" : "electricity";
  const data = useHouseholdData();

  const bills: Bill[] = useMemo(
    () =>
      data.bills
        .filter((b) => b.utilityType === utility)
        .sort((a, b) => b.billingEndDate.localeCompare(a.billingEndDate)),
    [data.bills, utility],
  );
  const billId = params.get("bill") ?? bills[0]?.id;
  const bill = bills.find((b) => b.id === billId) ?? bills[0];
  const olderBills = bill
    ? bills.filter((b) => b.billingEndDate <= bill.billingStartDate)
    : [];
  const compareParam = params.get("compare");
  const compareBill =
    compareParam === "none"
      ? undefined
      : (olderBills.find((b) => b.id === compareParam) ?? olderBills[0]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(key, value);
    if (key === "bill") next.delete("compare");
    if (key === "utility") {
      next.delete("bill");
      next.delete("compare");
    }
    router.replace(`/investigate?${next.toString()}`);
  };

  const report = useMemo(() => {
    if (!bill || !data.derived || !data.household) return null;
    const d = data.derived;
    if (utility === "electricity") {
      return investigateElectricityBill({
        bill,
        previousBill: compareBill,
        appliances: data.appliances,
        history: data.applianceHistory,
        logs: data.applianceUsageLogs,
        rooms: data.rooms,
        events: data.events,
        tariffVersions: data.tariffVersions,
        tariffPlanId: d.elecTariffPlanId,
        includeTaxes: d.includeElecTax,
      });
    }
    return investigateWaterBill({
      bill,
      previousBill: compareBill,
      activities: data.waterActivities,
      history: data.waterActivityHistory,
      logs: data.waterActivityLogs,
      rooms: data.rooms,
      members: data.members,
      occupantsCount: data.household.occupantsCount,
      events: data.events,
      tariffVersions: data.tariffVersions,
      tariffPlanId: d.waterTariffPlanId,
      includeVat: d.includeWaterVat,
      seweragePercent: d.seweragePct,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bill?.id,
    bill?.updatedAt,
    compareBill?.id,
    utility,
    data.derived,
    data.appliances,
    data.waterActivities,
    data.applianceUsageLogs,
    data.waterActivityLogs,
  ]);

  if (data.loading) return <SkeletonCard />;
  if (!data.household || !data.derived) {
    return (
      <EmptyState
        icon={<Search className="h-8 w-8" />}
        title="Set up your household first"
        description="Complete onboarding to investigate bills."
        action={
          <Button onClick={() => router.push("/onboarding")}>
            Start setup
          </Button>
        }
      />
    );
  }
  const currency = data.household.currency;

  const header = (
    <>
      <PageHeader
        title={
          utility === "electricity"
            ? "Why did I get this electricity bill?"
            : "Where did my water go?"
        }
        subtitle="Compares what your meter measured with what your inventory explains, for exactly the same billing period."
      />
      <div className="grid grid-cols-2 gap-2 mb-4 max-w-sm">
        <Button
          variant={utility === "electricity" ? "electricity" : "outline"}
          onClick={() => setParam("utility", "electricity")}
        >
          <Zap className="h-4 w-4 mr-1.5" /> Electricity
        </Button>
        <Button
          variant={utility === "water" ? "water" : "outline"}
          onClick={() => setParam("utility", "water")}
        >
          <Droplets className="h-4 w-4 mr-1.5" /> Water
        </Button>
      </div>
    </>
  );

  if (!bill || !report) {
    return (
      <div className="space-y-4">
        {header}
        <EmptyState
          icon={
            utility === "electricity" ? (
              <Zap className="h-8 w-8 text-amber-500" />
            ) : (
              <Droplets className="h-8 w-8 text-sky-500" />
            )
          }
          title={`Add a ${utility} bill to investigate`}
          description="Enter the billing dates, meter readings and units from your bill. UtilitySense then estimates your inventory's consumption for exactly the same days and shows what is explained and what is not."
          action={
            <Button
              onClick={() =>
                router.push(
                  utility === "electricity"
                    ? "/electricity/bills/new"
                    : "/water/bills/new",
                )
              }
            >
              Add {utility} bill
            </Button>
          }
        />
      </div>
    );
  }

  const saveReport = async () => {
    const ts = nowIso();
    const isE = utility === "electricity";
    const e = report as ElectricityInvestigationReport;
    const w = report as WaterInvestigationReport;
    await db.investigationReports.put({
      id: generateId("inv"),
      householdId: data.household!.id,
      utilityType: utility,
      billId: bill.id,
      compareBillId: compareBill?.id,
      title: `${isE ? "Electricity" : "Water"} bill ${formatShortDate(bill.billingStartDate)} – ${formatShortDate(bill.billingEndDate)}`,
      actualUnits: isE ? e.actualUnits : w.actualLitres / 1000,
      estimatedUnits: isE ? e.estimate.totalKwh : w.estimatedLitres / 1000,
      unexplainedUnits: isE ? e.unexplainedUnits : w.unexplainedLitres / 1000,
      coveragePercent: report.coveragePercent,
      payloadJson: JSON.stringify(report),
      createdAt: ts,
      updatedAt: ts,
    });
    notify(
      "Report saved",
      "A frozen copy is kept so later inventory edits will not change it.",
    );
  };

  return (
    <div className="space-y-4">
      {header}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="bill-select">Bill to investigate</Label>
            <SelectNative
              id="bill-select"
              value={bill.id}
              onChange={(e) => setParam("bill", e.target.value)}
            >
              {bills.map((b) => (
                <option key={b.id} value={b.id}>
                  {formatShortDate(b.billingStartDate)} –{" "}
                  {formatShortDate(b.billingEndDate)} ·{" "}
                  {formatNumber(b.consumedUnits, 1)}{" "}
                  {utility === "electricity" ? "kWh" : "m³"}
                </option>
              ))}
            </SelectNative>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="compare-select">Compare with (root cause)</Label>
            <SelectNative
              id="compare-select"
              value={compareBill?.id ?? "none"}
              onChange={(e) => setParam("compare", e.target.value)}
            >
              <option value="none">No comparison</option>
              {olderBills.map((b) => (
                <option key={b.id} value={b.id}>
                  {formatShortDate(b.billingStartDate)} –{" "}
                  {formatShortDate(b.billingEndDate)} ·{" "}
                  {formatNumber(b.consumedUnits, 1)}
                </option>
              ))}
            </SelectNative>
          </div>
        </CardContent>
      </Card>

      {utility === "electricity" ? (
        <ElectricityReportView
          r={report as ElectricityInvestigationReport}
          currency={currency}
        />
      ) : (
        <WaterReportView
          r={report as WaterInvestigationReport}
          currency={currency}
        />
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={saveReport}>
          <Save className="h-4 w-4 mr-1.5" /> Save report snapshot
        </Button>
        <Button variant="outline" onClick={() => router.push("/simulator")}>
          Simulate savings
        </Button>
        <Button variant="outline" onClick={() => router.push("/data-quality")}>
          Improve accuracy
        </Button>
      </div>
      <p className="text-xs text-muted-foreground flex gap-1.5">
        <HelpCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />{" "}
        {report.disclaimer}
      </p>
    </div>
  );
}

function Hero({
  actual,
  estimated,
  unexplained,
  coverage,
  unit,
  overWarning,
  actualNote,
}: {
  actual: number;
  estimated: number;
  unexplained: number;
  coverage: number;
  unit: string;
  overWarning?: string;
  actualNote: string;
}) {
  const over = unexplained < 0;
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile
          label="Actual (meter)"
          value={`${formatNumber(actual, unit === "L" ? 0 : 1)} ${unit}`}
          note={actualNote}
          tone="emerald"
        />
        <Tile
          label="Explained by inventory"
          value={`${formatNumber(estimated, unit === "L" ? 0 : 1)} ${unit}`}
          note="Estimated"
        />
        <Tile
          label={over ? "Overestimated by" : "Unexplained"}
          value={`${formatNumber(Math.abs(unexplained), unit === "L" ? 0 : 1)} ${unit}`}
          note={over ? "Estimate > meter" : "Actual − estimated"}
          tone={Math.abs(unexplained) > actual * 0.1 ? "danger" : undefined}
        />
        <Tile
          label="Accounted for"
          value={`${formatNumber(Math.min(coverage, 999), 0)}%`}
          note="Estimated ÷ actual"
        />
      </div>
      <div className="mt-2">
        <ShareBar
          percent={Math.min(100, coverage)}
          color={coverage > 110 ? "#ef4444" : "#059669"}
        />
      </div>
      {overWarning && (
        <div
          className="mt-3 flex gap-2 rounded-xl border border-orange-300 bg-orange-50 p-3 text-sm text-orange-900 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-200"
          role="alert"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{overWarning}</span>
        </div>
      )}
    </>
  );
}

function Tile({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "emerald" | "danger";
}) {
  return (
    <Card
      className={cn(
        tone === "danger" && "border-red-300 dark:border-red-900",
        tone === "emerald" && "border-emerald-300 dark:border-emerald-900",
      )}
    >
      <CardContent className="p-3.5">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p
          className={cn(
            "text-lg sm:text-xl font-bold tabular-nums mt-1",
            tone === "danger" && "text-red-600 dark:text-red-400",
          )}
        >
          {value}
        </p>
        {note && (
          <p className="text-[11px] text-muted-foreground mt-0.5">{note}</p>
        )}
      </CardContent>
    </Card>
  );
}

function RootCauseCard({
  rc,
  currency,
}: {
  rc: RootCauseResult;
  currency: CurrencyCode;
}) {
  const Icon = rc.direction === "decrease" ? TrendingDown : TrendingUp;
  const maxAbs = Math.max(
    1e-9,
    ...rc.contributors.map((c) => Math.abs(c.units)),
  );
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Icon
            className={cn(
              "h-4 w-4",
              rc.direction === "increase" ? "text-red-500" : "text-emerald-600",
            )}
          />{" "}
          What changed since the previous bill
        </CardTitle>
        <CardDescription>{rc.headline}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
            Estimated contributors ({rc.unit})
          </p>
          <ul className="space-y-2.5">
            {rc.contributors.map((c) => (
              <li key={c.id} className="space-y-1">
                <div className="flex items-start gap-2 text-sm">
                  <span className="flex-1 min-w-0">{c.label}</span>
                  <EvidenceBadge kind={c.classification} />
                  <span className="tabular-nums font-semibold w-20 text-right">
                    {c.kind === "event"
                      ? "–"
                      : `${c.units > 0 ? "+" : ""}${formatNumber(c.units, rc.unit === "m³" ? 2 : 1)}`}
                  </span>
                </div>
                {c.kind !== "event" && (
                  <ShareBar
                    percent={(Math.abs(c.units) / maxAbs) * 100}
                    color={
                      c.kind === "unexplained"
                        ? "#9ca3af"
                        : c.units > 0
                          ? "#ef4444"
                          : "#059669"
                    }
                  />
                )}
                <Explain title="Evidence and calculation">
                  <p>{c.evidence}</p>
                  <p className="font-mono">{c.calculation}</p>
                </Explain>
              </li>
            ))}
          </ul>
          {rc.dataGaps.map((g) => (
            <p
              key={g}
              className="mt-3 text-xs rounded-lg bg-muted p-2.5 text-muted-foreground"
            >
              {g}
            </p>
          ))}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
            Why the amount changed (
            {formatCurrency(rc.totalPayableDelta, currency)} payable)
          </p>
          <ul className="divide-y rounded-xl border">
            {rc.costDrivers.map((d) => (
              <li key={d.key} className="p-2.5 text-sm">
                <div className="flex items-center gap-2">
                  <span className="flex-1">{d.label}</span>
                  <span
                    className={cn(
                      "tabular-nums font-semibold",
                      d.amountLkr > 0.5
                        ? "text-red-600 dark:text-red-400"
                        : d.amountLkr < -0.5
                          ? "text-emerald-600"
                          : "text-muted-foreground",
                    )}
                  >
                    {d.amountLkr > 0 ? "+" : ""}
                    {formatCurrency(d.amountLkr, currency)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {d.explanation}
                </p>
              </li>
            ))}
          </ul>
          {rc.thresholdCrossings.map((t) => (
            <p
              key={t}
              className="mt-2 text-xs flex gap-1.5 text-orange-700 dark:text-orange-300"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              {t}
            </p>
          ))}
          <Explain className="mt-2" title="Method">
            <p>
              Consumption is normalized by billing days. The duration effect is
              the previous daily use × the change in days. The rest is the
              change in daily use.
            </p>
            <p>
              Costs: previous consumption priced with the previous tariff, then
              the current days, the current consumption, and finally the current
              tariff. Each step's difference is one driver. Taxes, unpaid
              balances and adjustments come straight from the bills and are kept
              separate from consumption.
            </p>
          </Explain>
        </div>
      </CardContent>
    </Card>
  );
}

function ElectricityReportView({
  r,
  currency,
}: {
  r: ElectricityInvestigationReport;
  currency: CurrencyCode;
}) {
  const kwh = (v: number) => `${formatNumber(v, 1)} kWh`;
  const items = r.estimate.items.filter((i) => i.totalKwh > 0);
  return (
    <div className="space-y-4">
      <Hero
        actual={r.actualUnits}
        estimated={r.estimate.totalKwh}
        unexplained={r.unexplainedUnits}
        coverage={r.coveragePercent}
        unit="kWh"
        overWarning={r.overestimationWarning}
        actualNote={
          r.actualSource === "meter_readings_on_bill"
            ? "Current − previous reading"
            : "Units on bill"
        }
      />
      {r.meterCheck && (
        <p
          className={cn(
            "text-xs flex gap-1.5",
            r.meterCheck.matchesBillUnits
              ? "text-muted-foreground"
              : "text-orange-700 dark:text-orange-300",
          )}
        >
          {r.meterCheck.matchesBillUnits ? (
            <CheckCircle2 className="h-3.5 w-3.5 mt-0.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5" />
          )}
          Meter {formatNumber(r.meterCheck.previousReading, 0)}{" "}
          {formatNumber(r.meterCheck.currentReading, 0)} ={" "}
          {formatNumber(r.meterCheck.difference, 1)} kWh
          {r.meterCheck.matchesBillUnits
            ? " (matches billed units)"
            : ` (bill says ${r.bill.consumedUnits} kWh)`}
        </p>
      )}
      <Explain>
        <p>
          Period: {formatShortDate(r.periodStart)} to{" "}
          {formatShortDate(r.periodEnd)} ({r.billingDays} days). Each appliance
          is calculated day by day with the specification and schedule that
          applied on that date. Days with usage logs use the log instead of the
          schedule.
        </p>
        <p>
          Unexplained = Actual − Estimated = {formatNumber(r.actualUnits, 2)} −{" "}
          {formatNumber(r.estimate.totalKwh, 2)} ={" "}
          {formatNumber(r.unexplainedUnits, 2)} kWh.
        </p>
        <p>
          Coverage = Estimated ÷ Actual × 100 ={" "}
          {formatNumber(r.coveragePercent, 1)}%.
        </p>
        <p>
          Tariff model total for {formatNumber(r.actualUnits, 1)} kWh:{" "}
          {formatCurrency(r.modeledBillAtActual, currency)} (recorded
          current-period charges:{" "}
          {formatCurrency(r.bill.currentPeriodTotal, currency)}).
        </p>
        {r.estimate.backfilledKwh > 0.5 && (
          <p>
            {formatNumber(r.estimate.backfilledKwh, 1)} kWh comes from days
            before an appliance's first record. It assumes the appliance was
            used the same way then.
          </p>
        )}
      </Explain>

      {r.rootCause && <RootCauseCard rc={r.rootCause} currency={currency} />}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            Where the units went (estimated)
          </CardTitle>
          <CardDescription>
            Top appliances by estimated kWh in this billing period.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <HBarRanking
            rows={items
              .slice(0, 10)
              .map((i) => ({ name: i.name, value: i.totalKwh }))}
            color={ELECTRICITY_COLOR}
            valueFormatter={kwh}
          />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">By room</CardTitle>
          </CardHeader>
          <CardContent>
            <DonutBreakdown
              rows={r.estimate.byRoom.map((x) => ({
                name: x.roomName,
                value: x.totalKwh,
              }))}
              valueFormatter={kwh}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">By appliance category</CardTitle>
          </CardHeader>
          <CardContent>
            <DonutBreakdown
              rows={r.estimate.byCategory.map((x) => ({
                name: CATEGORY_LABEL(x.category),
                value: x.totalKwh,
              }))}
              valueFormatter={kwh}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            Estimated bill contribution
          </CardTitle>
          <CardDescription>
            Allocated cost shares the energy charge by kWh. The saving if
            removed is the real drop in the whole bill with block tariffs, which
            is usually different.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="text-left font-medium p-2.5">Appliance</th>
                  <th className="text-right font-medium p-2.5">kWh</th>
                  <th className="text-right font-medium p-2.5">Share</th>
                  <th className="text-right font-medium p-2.5 hidden sm:table-cell">
                    Allocated
                  </th>
                  <th className="text-right font-medium p-2.5">
                    Saving if removed
                  </th>
                  <th className="text-left font-medium p-2.5 hidden md:table-cell">
                    Source
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.applianceId} className="border-b last:border-0">
                    <td className="p-2.5">
                      <Link
                        href={`/appliances/${i.applianceId}`}
                        className="hover:underline"
                      >
                        {i.name}
                      </Link>
                    </td>
                    <td className="p-2.5 text-right tabular-nums">
                      {formatNumber(i.totalKwh, 1)}
                    </td>
                    <td className="p-2.5 text-right tabular-nums">
                      {formatNumber(i.sharePercent, 1)}%
                    </td>
                    <td className="p-2.5 text-right tabular-nums hidden sm:table-cell">
                      {formatCurrency(i.allocatedEnergyCost, currency, 0)}
                    </td>
                    <td className="p-2.5 text-right tabular-nums">
                      {formatCurrency(
                        i.marginalSavingsIfRemoved ?? 0,
                        currency,
                        0,
                      )}
                    </td>
                    <td className="p-2.5 hidden md:table-cell">
                      <SourceBadge source={i.primarySource} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Plug className="h-4 w-4" /> Standby consumption
            </CardTitle>
            <CardDescription>
              {kwh(r.standby.kwh)} ({formatNumber(r.standby.sharePercent, 1)}%
              of the estimate) from devices left plugged in.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {r.standby.top.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No standby loads are modeled. Add standby watts for TVs, ACs,
                computers and microwaves.
              </p>
            ) : (
              <ul className="text-sm space-y-1">
                {r.standby.top.map((s) => (
                  <li key={s.name} className="flex justify-between">
                    <span>{s.name}</span>
                    <span className="tabular-nums">{kwh(s.kwh)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Peak time of day (estimated)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-2">
            {r.peakBand ? (
              <>
                <p>
                  Most intensive:{" "}
                  <strong>
                    {TIME_BANDS.find((b) => b.key === r.peakBand!.band)!.label}
                  </strong>{" "}
                  ({TIME_BANDS.find((b) => b.key === r.peakBand!.band)!.range}),{" "}
                  {formatNumber(r.peakBand.sharePercent, 0)}% of estimated kWh.
                </p>
                <p className="text-xs text-muted-foreground">
                  Expected to run then:{" "}
                  {r.peakBand.topAppliances.map((a) => a.name).join(", ") ||
                    "-"}
                </p>
                <Link
                  href="/electricity/time-of-day"
                  className="text-xs text-primary hover:underline"
                >
                  Open time-of-day timeline
                </Link>
              </>
            ) : (
              <p className="text-muted-foreground">
                Add appliances with schedules.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {r.missingAppliances.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Possibly missing appliances
            </CardTitle>
            <CardDescription>
              Common appliances not in your inventory. Typical figures are
              illustrative and are not added to any estimate.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {r.missingAppliances.slice(0, 6).map((m) => (
                <li key={m.category} className="flex items-start gap-3 text-sm">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium">
                      {m.label}{" "}
                      <span className="text-xs text-muted-foreground font-normal">
                        ≈ {kwh(m.typicalPeriodKwh)} typical
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">{m.hint}</p>
                  </div>
                  <EvidenceBadge kind="possible" />
                  <Link
                    href={`/appliances/new?category=${m.category}`}
                    className="text-xs text-primary hover:underline shrink-0 mt-0.5"
                  >
                    Add
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <AssumptionsAndSteps
        issues={r.questionableAssumptions}
        steps={r.investigationSteps}
        quality={r.quality}
      />
    </div>
  );
}

function AssumptionsAndSteps({
  issues,
  steps,
  quality,
}: {
  issues: ElectricityInvestigationReport["questionableAssumptions"];
  steps: string[];
  quality: ElectricityInvestigationReport["quality"];
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <ClipboardList className="h-4 w-4" /> Recommended investigation
            steps
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal pl-5 space-y-1.5 text-sm">
            {steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Lightbulb className="h-4 w-4" /> Questionable assumptions
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <QualityBadge rating={quality.rating} />
            <span className="text-xs text-muted-foreground">
              {formatNumber(quality.reliabilityPercent, 0)}% source reliability
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {issues.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No input problems detected.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {issues.slice(0, 8).map((i, idx) => (
                <li key={`${i.entityId}_${idx}`} className="flex gap-2">
                  <Badge
                    variant={
                      i.severity === "high"
                        ? "destructive"
                        : i.severity === "medium"
                          ? "warning"
                          : "muted"
                    }
                    className="shrink-0 h-fit"
                  >
                    {i.severity}
                  </Badge>
                  <div>
                    <p>
                      {i.href ? (
                        <Link
                          href={i.href}
                          className="font-medium hover:underline"
                        >
                          {i.entityName}
                        </Link>
                      ) : (
                        <span className="font-medium">{i.entityName}</span>
                      )}
                      : {i.issue}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {i.suggestion}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function WaterReportView({
  r,
  currency,
}: {
  r: WaterInvestigationReport;
  currency: CurrencyCode;
}) {
  const lit = (v: number) => `${formatNumber(v, 0)} L`;
  const items = r.estimate.items.filter(
    (i) => !i.supplyOnly && i.totalLitres > 0,
  );
  return (
    <div className="space-y-4">
      <Hero
        actual={r.actualLitres}
        estimated={r.estimatedLitres}
        unexplained={r.unexplainedLitres}
        coverage={r.coveragePercent}
        unit="L"
        overWarning={
          r.overestimated
            ? `Estimated activities (${lit(r.estimatedLitres)}) exceed the metered ${lit(r.actualLitres)}. Some durations, frequencies or occupant counts are probably overstated.`
            : undefined
        }
        actualNote={`${formatNumber(r.actualLitres / 1000, 2)} m³ · ${formatNumber(r.perPersonLitresPerDay, 0)} L/person/day`}
      />
      <Explain>
        <p>
          Flow-based: L/min × minutes × uses. Volume-based: L/use × uses. 1 unit
          = 1 m³ = 1,000 L.
        </p>
        <p>
          Unexplained = {lit(r.actualLitres)} − {lit(r.estimatedLitres)} ={" "}
          {lit(r.unexplainedLitres)}.
        </p>
        {r.estimate.supplyOnlyLitres > 0 && (
          <p>
            Tank filling ({lit(r.estimate.supplyOnlyLitres)}) was excluded
            because it supplies activities already counted.
          </p>
        )}
      </Explain>

      {r.rootCause && <RootCauseCard rc={r.rootCause} currency={currency} />}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            Highest-consuming water activities
          </CardTitle>
        </CardHeader>
        <CardContent>
          <HBarRanking
            rows={items
              .slice(0, 10)
              .map((i) => ({ name: i.name, value: i.totalLitres }))}
            color={WATER_COLOR}
            valueFormatter={lit}
          />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">By room</CardTitle>
          </CardHeader>
          <CardContent>
            <DonutBreakdown
              rows={r.estimate.byRoom.map((x) => ({
                name: x.roomName,
                value: x.litres,
              }))}
              valueFormatter={lit}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">By fixture</CardTitle>
          </CardHeader>
          <CardContent>
            <DonutBreakdown
              rows={r.estimate.byFixture.map((x) => ({
                name: x.fixture,
                value: x.litres,
              }))}
              valueFormatter={lit}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">By household member</CardTitle>
          </CardHeader>
          <CardContent>
            <DonutBreakdown
              rows={r.estimate.byMember.map((x) => ({
                name: x.memberName,
                value: x.litres,
              }))}
              valueFormatter={lit}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Charges on this bill</CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-1">
            {(
              [
                ["Water usage charge", r.chargeBreakdown.usage],
                ["Service charge", r.chargeBreakdown.service],
                ["Sewerage", r.chargeBreakdown.sewerage],
                ["Taxes (VAT)", r.chargeBreakdown.taxes],
                ["Adjustments / other", r.chargeBreakdown.adjustments],
                [
                  "Outstanding balance (not consumption)",
                  r.chargeBreakdown.outstanding,
                ],
              ] as Array<[string, number]>
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <span className="text-muted-foreground">{k}</span>
                <span className="tabular-nums">
                  {formatCurrency(v, currency)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Savings opportunities</CardTitle>
          </CardHeader>
          <CardContent>
            {r.savingsOpportunities.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Add water activities to see opportunities.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {r.savingsOpportunities.map((s) => (
                  <li key={s.label}>
                    <div className="flex justify-between gap-2">
                      <span>{s.label}</span>
                      <span className="tabular-nums font-semibold text-emerald-600">
                        {formatCurrency(s.billSavingsLkr, currency)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {s.explanation}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {r.potentialReasons.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Possible reasons</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc pl-5 text-sm space-y-1">
              {r.potentialReasons.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <Link
              href="/leak-detection"
              className="text-xs text-primary hover:underline mt-2 inline-block"
            >
              Run the no-use meter test
            </Link>
          </CardContent>
        </Card>
      )}

      <AssumptionsAndSteps
        issues={r.questionableAssumptions}
        steps={r.investigationSteps}
        quality={r.quality}
      />
    </div>
  );
}
