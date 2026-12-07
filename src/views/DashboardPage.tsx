"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Zap,
  Droplets,
  Wallet,
  CreditCard,
  Calendar,
  TrendingUp,
  TrendingDown,
  Cpu,
  Waves,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Plus,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { DateRangePreset, useAppStore } from "@/store/useAppStore";
import {
  PageHeader,
  StatCard,
  DataProvenanceBadge,
  EmptyState,
  SkeletonCard,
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
import { Input, SelectNative } from "@/components/ui/input";
import { Progress } from "@/components/ui/controls";
import { formatCurrency, formatNumber } from "@/utils/formatters";
import { addDaysIso, formatShortDate, todayIso } from "@/utils/dates";

const CHART_COLORS = [
  "#059669",
  "#f59e0b",
  "#0ea5e9",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
];

export function DashboardPage() {
  const router = useRouter();
  const {
    dateRangePreset,
    setDateRangePreset,
    customStartDate,
    customEndDate,
    setCustomDateRange,
    setQuickAddOpen,
  } = useAppStore();
  const data = useHouseholdData();

  if (data.loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (!data.household || !data.derived) {
    return (
      <EmptyState
        icon={<Sparkles className="h-9 w-9 text-emerald-600" />}
        title="Welcome to UtilitySense"
        description="Complete quick household onboarding to track bills, appliances, meter readings, forecasts, and personalized savings."
        action={
          <div className="flex flex-wrap gap-2 justify-center">
            <Button onClick={() => router.push("/onboarding")}>
              Start Household Setup
            </Button>
          </div>
        }
      />
    );
  }

  const { household, derived, events } = data;
  const currency = household.currency;
  const {
    currentWindow,
    electricityBills,
    waterBills,
    electricitySummary,
    waterSummary,
    electricityForecast,
    waterForecast,
    activeBudget,
    electricityBudgetEval,
    waterBudgetEval,
    insights,
    unpaidBills,
    totalOutstandingLkr,
  } = derived;

  // Date range filter logic for charts & filtered metrics
  const refToday = todayIso(household.timezone);
  const { filterStart, filterEnd } = (() => {
    switch (dateRangePreset) {
      case "current_period":
        return {
          filterStart: currentWindow.startDate,
          filterEnd: currentWindow.endDate,
        };
      case "last_month":
        return { filterStart: addDaysIso(refToday, -35), filterEnd: refToday };
      case "last_3_months":
        return { filterStart: addDaysIso(refToday, -95), filterEnd: refToday };
      case "last_6_months":
        return { filterStart: addDaysIso(refToday, -185), filterEnd: refToday };
      case "last_12_months":
        return { filterStart: addDaysIso(refToday, -370), filterEnd: refToday };
      case "custom":
        return {
          filterStart: customStartDate || addDaysIso(refToday, -185),
          filterEnd: customEndDate || refToday,
        };
    }
  })();

  const filteredElecBills = electricityBills.filter(
    (b) => b.billingEndDate >= filterStart && b.billingStartDate <= filterEnd,
  );
  const filteredWaterBills = waterBills.filter(
    (b) => b.billingEndDate >= filterStart && b.billingStartDate <= filterEnd,
  );

  // Compute monthly combined series for charts
  const monthMap = new Map<
    string,
    {
      month: string;
      elecKwh: number;
      elecEstKwh: number;
      elecCost: number;
      waterM3: number;
      waterEstM3: number;
      waterCost: number;
    }
  >();

  for (const b of [...filteredElecBills].reverse()) {
    const m = b.billingEndDate.slice(0, 7);
    const cur = monthMap.get(m) ?? {
      month: m,
      elecKwh: 0,
      elecEstKwh: Number(electricitySummary.totalPeriodKwh.toFixed(1)),
      elecCost: 0,
      waterM3: 0,
      waterEstM3: Number(waterSummary.totalCubicMetres.toFixed(2)),
      waterCost: 0,
    };
    cur.elecKwh += b.consumedUnits;
    cur.elecCost += b.currentPeriodTotal;
    monthMap.set(m, cur);
  }

  for (const b of [...filteredWaterBills].reverse()) {
    const m = b.billingEndDate.slice(0, 7);
    const cur = monthMap.get(m) ?? {
      month: m,
      elecKwh: 0,
      elecEstKwh: Number(electricitySummary.totalPeriodKwh.toFixed(1)),
      elecCost: 0,
      waterM3: 0,
      waterEstM3: Number(waterSummary.totalCubicMetres.toFixed(2)),
      waterCost: 0,
    };
    cur.waterM3 += b.consumedUnits;
    cur.waterCost += b.currentPeriodTotal;
    monthMap.set(m, cur);
  }

  const trendSeries = Array.from(monthMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month),
  );

  // Current month estimated total expenses
  const currentMonthEstimatedTotal =
    electricityForecast.expectedFinalBillLkr +
    waterForecast.expectedFinalBillLkr;

  const combinedBudget =
    activeBudget?.combinedCostBudget ??
    ((activeBudget?.electricityCostBudget ?? 0) +
      (activeBudget?.waterCostBudget ?? 0) ||
      undefined);

  const estimatedSpendToDate =
    electricityBudgetEval.estimatedCostToDate +
    waterBudgetEval.estimatedCostToDate;
  const budgetRemaining =
    combinedBudget !== undefined
      ? combinedBudget - estimatedSpendToDate
      : undefined;

  const latestElec = electricityBills[0];
  const prevElec = electricityBills[1];
  const elecChangePct =
    latestElec && prevElec && prevElec.consumedUnits > 0
      ? ((latestElec.consumedUnits / Math.max(1, latestElec.billingDays) -
          prevElec.consumedUnits / Math.max(1, prevElec.billingDays)) /
          (prevElec.consumedUnits / Math.max(1, prevElec.billingDays))) *
        100
      : null;

  const topAppliance = electricitySummary.items[0];
  const topWaterActivity = waterSummary.items[0];
  const nextDueBill = unpaidBills[0];

  // Potential monthly savings estimate (20% AC/top load trim + LED/standby check)
  const potentialMonthlySavings =
    (topAppliance?.marginalSavingsIfRemoved
      ? topAppliance.marginalSavingsIfRemoved * 0.2
      : 0) +
    (electricitySummary.totalStandbyKwh > 0
      ? electricitySummary.totalStandbyKwh * 28
      : 0);

  const appliancePieData = electricitySummary.items.slice(0, 5).map((item) => ({
    name: item.name,
    value: Number(item.totalPeriodKwh.toFixed(1)),
    id: item.applianceId,
  }));

  const roomBarData = electricitySummary.byRoom.slice(0, 6).map((rm) => ({
    room: rm.roomName,
    kWh: Number(rm.totalKwh.toFixed(1)),
  }));

  const waterBarData = waterSummary.items.slice(0, 6).map((w) => ({
    activity: w.name,
    m3: Number(w.totalCubicMetres.toFixed(2)),
    id: w.activityId,
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Overview · ${household.name}`}
        subtitle={`Cycle ${formatShortDate(currentWindow.startDate)} – ${formatShortDate(currentWindow.endDate)} (${currentWindow.elapsedDays}/${currentWindow.billingDays} days elapsed)`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SelectNative
              aria-label="Dashboard date range"
              className="min-h-[40px] h-10 w-auto text-xs sm:text-sm"
              value={dateRangePreset}
              onChange={(e) =>
                setDateRangePreset(e.target.value as DateRangePreset)
              }
            >
              <option value="current_period">Current billing period</option>
              <option value="last_month">Last month</option>
              <option value="last_3_months">Last 3 months</option>
              <option value="last_6_months">Last 6 months</option>
              <option value="last_12_months">Last 12 months</option>
              <option value="custom">Custom date range</option>
            </SelectNative>
            <Button size="sm" onClick={() => setQuickAddOpen(true)}>
              <Plus className="h-4 w-4" /> Quick Log
            </Button>
          </div>
        }
      />

      {dateRangePreset === "custom" && (
        <Card>
          <CardContent className="p-3 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium">From</span>
              <Input
                type="date"
                className="h-9 min-h-[36px] w-auto"
                value={customStartDate}
                onChange={(e) =>
                  setCustomDateRange(e.target.value, customEndDate)
                }
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium">To</span>
              <Input
                type="date"
                className="h-9 min-h-[36px] w-auto"
                value={customEndDate}
                onChange={(e) =>
                  setCustomDateRange(customStartDate, e.target.value)
                }
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Provenance Legend */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>Data Labels:</span>
        <DataProvenanceBadge kind="official_bill" />
        <DataProvenanceBadge kind="meter_reading" />
        <DataProvenanceBadge kind="estimated" />
        <DataProvenanceBadge kind="forecast" />
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          tone="emerald"
          title="Est. Month Total Utilities"
          value={formatCurrency(currentMonthEstimatedTotal, currency)}
          subvalue={`Spend to date est. ${formatCurrency(estimatedSpendToDate, currency)}`}
          icon={<Wallet className="h-5 w-5" />}
          badge={<DataProvenanceBadge kind="forecast" />}
          onClick={() => router.push("/analytics")}
        />
        <StatCard
          tone="electricity"
          title="Estimated Next Electricity Bill"
          value={formatCurrency(
            electricityForecast.expectedFinalBillLkr,
            currency,
          )}
          subvalue={`${formatNumber(electricityForecast.observedUnitsToDate, 1)} kWh to date → ${formatNumber(electricityForecast.expectedFinalUnits, 1)} kWh proj.`}
          icon={<Zap className="h-5 w-5" />}
          badge={
            <DataProvenanceBadge
              kind={
                electricityForecast.method === "meter_based"
                  ? "meter_reading"
                  : "estimated"
              }
            />
          }
          onClick={() => router.push("/electricity")}
        />
        <StatCard
          tone="water"
          title="Estimated Next Water Bill"
          value={formatCurrency(waterForecast.expectedFinalBillLkr, currency)}
          subvalue={`${formatNumber(waterForecast.observedUnitsToDate, 2)} m³ to date → ${formatNumber(waterForecast.expectedFinalUnits, 2)} m³ proj.`}
          icon={<Droplets className="h-5 w-5" />}
          badge={
            <DataProvenanceBadge
              kind={
                waterForecast.method === "meter_based"
                  ? "meter_reading"
                  : "estimated"
              }
            />
          }
          onClick={() => router.push("/water")}
        />
        <StatCard
          tone={totalOutstandingLkr > 0 ? "danger" : "emerald"}
          title="Outstanding Payments"
          value={formatCurrency(totalOutstandingLkr, currency)}
          subvalue={
            nextDueBill
              ? `Next due ${formatShortDate(nextDueBill.dueDate)} (${nextDueBill.providerName})`
              : "All recorded bills settled"
          }
          icon={<CreditCard className="h-5 w-5" />}
          badge={
            nextDueBill ? (
              <Badge
                variant={
                  nextDueBill.paymentStatus === "overdue"
                    ? "destructive"
                    : "warning"
                }
              >
                <Calendar className="h-3 w-3" /> {unpaidBills.length} pending
              </Badge>
            ) : (
              <Badge variant="success">Up to date</Badge>
            )
          }
          onClick={() => router.push("/payments")}
        />
      </div>

      {/* Secondary KPI Strip: Budget, Change vs Previous, Top Consumers, Potential Savings */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Monthly Budget Remaining"
          value={
            budgetRemaining !== undefined
              ? formatCurrency(budgetRemaining, currency)
              : "Not configured"
          }
          subvalue={
            combinedBudget
              ? `Combined budget ${formatCurrency(combinedBudget, currency)}`
              : "Tap to set electricity & water limits"
          }
          icon={<Wallet className="h-5 w-5" />}
          onClick={() => router.push("/budgets")}
        />
        <StatCard
          title="Consumption vs Prior Period"
          value={
            elecChangePct !== null
              ? `${elecChangePct >= 0 ? "+" : ""}${elecChangePct.toFixed(1)}% /day`
              : "Need 2+ bills"
          }
          subvalue={
            latestElec && prevElec
              ? `${latestElec.consumedUnits} vs ${prevElec.consumedUnits} kWh (day-normalized)`
              : "Add historical bills for comparison"
          }
          icon={
            elecChangePct !== null && elecChangePct > 0 ? (
              <TrendingUp className="h-5 w-5 text-red-500" />
            ) : (
              <TrendingDown className="h-5 w-5 text-emerald-600" />
            )
          }
          onClick={() => router.push("/insights")}
        />
        <StatCard
          title="Highest Consuming Drivers"
          value={topAppliance ? topAppliance.name : "No appliances"}
          subvalue={`Elec: ${topAppliance ? `${formatNumber(topAppliance.totalPeriodKwh, 1)} kWh` : "-"} · Water: ${topWaterActivity ? topWaterActivity.name : "-"}`}
          icon={
            topAppliance ? (
              <Cpu className="h-5 w-5" />
            ) : (
              <Waves className="h-5 w-5" />
            )
          }
          onClick={() =>
            router.push(
              topAppliance
                ? `/appliances/${topAppliance.applianceId}`
                : "/appliances/new",
            )
          }
        />
        <StatCard
          tone="emerald"
          title="Potential Monthly Savings"
          value={formatCurrency(potentialMonthlySavings, currency)}
          subvalue="Illustrative estimate via What-If Simulator & standby trimming"
          icon={<Sparkles className="h-5 w-5" />}
          onClick={() => router.push("/simulator")}
        />
      </div>

      {/* Budget Progress Bars */}
      {(activeBudget?.electricityCostBudget ||
        activeBudget?.waterCostBudget) && (
        <Card>
          <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="font-medium flex items-center gap-1.5">
                  <Zap className="h-4 w-4 text-amber-500" /> Electricity Budget
                  Pace
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {electricityBudgetEval.costProgressPercent.toFixed(0)}% used
                </span>
              </div>
              <Progress
                value={electricityBudgetEval.costProgressPercent}
                indicatorClassName={
                  electricityBudgetEval.costProgressPercent >= 90
                    ? "bg-red-500"
                    : "bg-amber-500"
                }
              />
              <p className="text-xs text-muted-foreground">
                {electricityBudgetEval.guidanceMessage}
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="font-medium flex items-center gap-1.5">
                  <Droplets className="h-4 w-4 text-sky-500" /> Water Budget
                  Pace
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {waterBudgetEval.costProgressPercent.toFixed(0)}% used
                </span>
              </div>
              <Progress
                value={waterBudgetEval.costProgressPercent}
                indicatorClassName={
                  waterBudgetEval.costProgressPercent >= 90
                    ? "bg-red-500"
                    : "bg-sky-500"
                }
              />
              <p className="text-xs text-muted-foreground">
                {waterBudgetEval.guidanceMessage}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Interactive Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>
                  Electricity Usage & Modeled Benchmark (kWh)
                </CardTitle>
                <CardDescription>
                  Actual billed kWh vs current appliance inventory estimate
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/electricity")}
              >
                Details <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            {trendSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area
                    type="monotone"
                    dataKey="elecKwh"
                    name="Actual Billed (kWh)"
                    stroke="#f59e0b"
                    fill="#f59e0b"
                    fillOpacity={0.2}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="elecEstKwh"
                    name="Modeled Inventory (kWh)"
                    stroke="#059669"
                    strokeDasharray="4 4"
                    fill="transparent"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Add electricity bills to visualize usage trends.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Water Usage & Modeled Benchmark (m³)</CardTitle>
                <CardDescription>
                  Actual billed cubic metres vs activity estimate
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/water")}
              >
                Details <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            {trendSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area
                    type="monotone"
                    dataKey="waterM3"
                    name="Actual Water (m³)"
                    stroke="#0ea5e9"
                    fill="#0ea5e9"
                    fillOpacity={0.2}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="waterEstM3"
                    name="Modeled Activities (m³)"
                    stroke="#059669"
                    strokeDasharray="4 4"
                    fill="transparent"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Add water bills to visualize usage trends.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              Monthly Utility Expense Comparison ({currency})
            </CardTitle>
            <CardDescription>
              Electricity vs water charges by billing month
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {trendSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="elecCost"
                    name="Electricity"
                    stackId="a"
                    fill="#f59e0b"
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="waterCost"
                    name="Water"
                    stackId="a"
                    fill="#0ea5e9"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                No bill expenses recorded yet.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Appliance Consumption Breakdown</CardTitle>
                <CardDescription>
                  Tap any slice or open inventory for details
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/appliances")}
              >
                Inventory <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            {appliancePieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={appliancePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={2}
                    isAnimationActive={false}
                    onClick={(entry: { id?: string }) => {
                      if (entry?.id) router.push(`/appliances/${entry.id}`);
                    }}
                    className="cursor-pointer"
                  >
                    {appliancePieData.map((_, i) => (
                      <Cell
                        key={i}
                        fill={CHART_COLORS[i % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Add electrical appliances to inspect load share.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Room-Based Energy Breakdown (kWh)</CardTitle>
                <CardDescription>
                  Modeled cycle consumption by household zone
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/rooms")}
              >
                Rooms <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            {roomBarData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={roomBarData}
                  layout="vertical"
                  margin={{ left: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="room"
                    width={100}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="kWh"
                    fill="#059669"
                    radius={[0, 6, 6, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Assign appliances to rooms to see room breakdown.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Water Activity Breakdown (m³)</CardTitle>
                <CardDescription>
                  Estimated volume by household water end-use
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/water-activities")}
              >
                Activities <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="h-64">
            {waterBarData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={waterBarData}
                  layout="vertical"
                  margin={{ left: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="activity"
                    width={115}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="m3"
                    fill="#0ea5e9"
                    radius={[0, 6, 6, 0]}
                    isAnimationActive={false}
                    onClick={(entry: { id?: string }) => {
                      if (entry?.id)
                        router.push(`/water-activities/${entry.id}/edit`);
                    }}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Add water activities to break down water use.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Insights & Household Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Smart Alerts & Insights</CardTitle>
                <CardDescription>
                  Explainable observations from your utility records
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/insights">All Insights</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {insights.slice(0, 4).map((ins) => (
              <Link
                key={ins.id}
                href="/insights"
                className="flex items-start gap-3 rounded-xl border p-3 hover:bg-muted/50 transition-colors"
              >
                <AlertTriangle
                  className={`h-4 w-4 shrink-0 mt-0.5 ${
                    ins.severity === "critical"
                      ? "text-red-500"
                      : ins.severity === "warning"
                        ? "text-amber-500"
                        : "text-emerald-600"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-semibold">{ins.title}</p>
                    <Badge variant="muted" className="text-[10px] capitalize">
                      {ins.statusLabel}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                    {ins.possibleCause}
                  </p>
                </div>
              </Link>
            ))}
            {insights.length === 0 && (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No anomalies or alerts detected for current records.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Recent Household Events & Activity</CardTitle>
                <CardDescription>
                  Context timeline linked to usage periods
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/events">Timeline</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {events.slice(0, 4).map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border p-3 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{ev.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {formatShortDate(ev.startDate)}
                    {ev.endDate ? ` – ${formatShortDate(ev.endDate)}` : ""}
                  </p>
                </div>
                <Badge
                  variant={
                    ev.utilityType === "electricity"
                      ? "electricity"
                      : ev.utilityType === "water"
                        ? "water"
                        : "default"
                  }
                >
                  {ev.utilityType}
                </Badge>
              </div>
            ))}
            {events.length === 0 && (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No household consumption events logged yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
