import React from "react";
import { BarChart3, Table2 } from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from "recharts";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { calculateInventoryConsumptionSummary } from "@/engines/electricityConsumption";
import { calculateWaterInventorySummary } from "@/engines/waterConsumption";
import { PageHeader, EmptyState } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SelectNative } from "@/components/ui/input";
import { formatCurrency, formatNumber } from "@/utils/formatters";

const COLORS = ["#059669", "#f59e0b", "#0ea5e9", "#8b5cf6", "#ef4444", "#14b8a6"];

export function AnalyticsPage() {
  const { household, derived, appliances, waterActivities, rooms } = useHouseholdData();
  const [utilityFilter, setUtilityFilter] = React.useState<"both" | "electricity" | "water">("both");
  const [roomFilter, setRoomFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [showTables, setShowTables] = React.useState(false);

  if (!household || !derived) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-8 w-8" />}
        title="No analytics data"
        description="Set up a household or load Demo Mode to view comprehensive charts and comparisons."
      />
    );
  }

  const currency = household.currency;

  const eBills = derived.electricityBills
    .filter((b) => (statusFilter === "all" ? true : b.paymentStatus === statusFilter))
    .slice()
    .reverse();
  const wBills = derived.waterBills
    .filter((b) => (statusFilter === "all" ? true : b.paymentStatus === statusFilter))
    .slice()
    .reverse();

  const monthSeriesMap = new Map<
    string,
    {
      month: string;
      elecKwh: number;
      elecDaily: number;
      elecCost: number;
      waterM3: number;
      waterDailyLitres: number;
      waterCost: number;
      unexplainedElecKwh: number;
    }
  >();

  const scopedApps = appliances.filter(
    (a) => a.isActive && (roomFilter === "all" ? true : a.roomId === roomFilter)
  );
  const scopedWater = waterActivities.filter(
    (w) => w.isActive && (roomFilter === "all" ? true : w.roomId === roomFilter)
  );

  for (const b of eBills) {
    const m = b.billingEndDate.slice(0, 7);
    const inv = calculateInventoryConsumptionSummary(
      scopedApps,
      rooms,
      b.billingStartDate,
      b.billingEndDate
    );
    const cur = monthSeriesMap.get(m) ?? {
      month: m,
      elecKwh: 0,
      elecDaily: 0,
      elecCost: 0,
      waterM3: 0,
      waterDailyLitres: 0,
      waterCost: 0,
      unexplainedElecKwh: 0
    };
    cur.elecKwh += b.consumedUnits;
    cur.elecDaily = b.consumedUnits / Math.max(1, b.billingDays);
    cur.elecCost += b.currentPeriodTotal;
    cur.unexplainedElecKwh = Number((b.consumedUnits - inv.totalPeriodKwh).toFixed(1));
    monthSeriesMap.set(m, cur);
  }

  for (const b of wBills) {
    const m = b.billingEndDate.slice(0, 7);
    const cur = monthSeriesMap.get(m) ?? {
      month: m,
      elecKwh: 0,
      elecDaily: 0,
      elecCost: 0,
      waterM3: 0,
      waterDailyLitres: 0,
      waterCost: 0,
      unexplainedElecKwh: 0
    };
    cur.waterM3 += b.consumedUnits;
    cur.waterDailyLitres = (b.consumedUnits * 1000) / Math.max(1, b.billingDays);
    cur.waterCost += b.currentPeriodTotal;
    monthSeriesMap.set(m, cur);
  }

  const series = Array.from(monthSeriesMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  const elecInvSum = calculateInventoryConsumptionSummary(
    scopedApps,
    rooms,
    derived.currentWindow.startDate,
    derived.currentWindow.endDate
  );
  const waterInvSum = calculateWaterInventorySummary(
    scopedWater,
    rooms,
    household.occupantsCount,
    derived.currentWindow.startDate,
    derived.currentWindow.endDate
  );

  const budgetVsActual = [
    {
      name: "Electricity",
      budget: derived.activeBudget?.electricityCostBudget ?? 0,
      actual: derived.electricityBills[0]?.currentPeriodTotal ?? 0,
      forecast: derived.electricityForecast.expectedFinalBillLkr
    },
    {
      name: "Water",
      budget: derived.activeBudget?.waterCostBudget ?? 0,
      actual: derived.waterBills[0]?.currentPeriodTotal ?? 0,
      forecast: derived.waterForecast.expectedFinalBillLkr
    }
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Consumption Analytics"
        subtitle="Multi-period trends, daily normalized averages, room & member breakdowns, unexplained gaps, and numerical tables."
        actions={
          <Button variant="outline" size="sm" onClick={() => setShowTables(!showTables)}>
            <Table2 className="h-4 w-4" />
            {showTables ? "Show Charts" : "Accessible Numerical View"}
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2.5">
        <SelectNative
          aria-label="Filter utility"
          className="w-40"
          value={utilityFilter}
          onChange={(e) => setUtilityFilter(e.target.value as "both" | "electricity" | "water")}
        >
          <option value="both">Electricity & Water</option>
          <option value="electricity">Electricity only</option>
          <option value="water">Water only</option>
        </SelectNative>
        <SelectNative
          aria-label="Filter room"
          className="w-44"
          value={roomFilter}
          onChange={(e) => setRoomFilter(e.target.value)}
        >
          <option value="all">All rooms</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </SelectNative>
        <SelectNative
          aria-label="Filter payment status"
          className="w-40"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All bill statuses</option>
          <option value="paid">Paid</option>
          <option value="partial">Partial</option>
          <option value="unpaid">Unpaid</option>
          <option value="overdue">Overdue</option>
        </SelectNative>
      </div>

      {showTables ? (
        <Card>
          <CardHeader>
            <CardTitle>Accessible Numerical Breakdown Table</CardTitle>
            <CardDescription>Exact tabular figures for screen readers and direct inspection.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-3">Month</th>
                  <th className="py-2 px-3 text-right">Elec (kWh)</th>
                  <th className="py-2 px-3 text-right">Avg kWh/day</th>
                  <th className="py-2 px-3 text-right">Elec Cost</th>
                  <th className="py-2 px-3 text-right">Water (m³)</th>
                  <th className="py-2 px-3 text-right">Avg L/day</th>
                  <th className="py-2 px-3 text-right">Water Cost</th>
                  <th className="py-2 pl-3 text-right">Unexplained kWh</th>
                </tr>
              </thead>
              <tbody>
                {series.map((row) => (
                  <tr key={row.month} className="border-b">
                    <td className="py-2 pr-3 font-medium">{row.month}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{formatNumber(row.elecKwh, 1)}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{formatNumber(row.elecDaily, 2)}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{formatCurrency(row.elecCost, currency)}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{formatNumber(row.waterM3, 2)}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{formatNumber(row.waterDailyLitres, 0)}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{formatCurrency(row.waterCost, currency)}</td>
                    <td className="py-2 pl-3 text-right tabular-nums">{formatNumber(row.unexplainedElecKwh, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {utilityFilter !== "water" && (
            <Card>
              <CardHeader>
                <CardTitle>Average Daily Electricity Usage (kWh/day)</CardTitle>
                <CardDescription>Normalized by billing days for fair month comparisons</CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="elecDaily" name="kWh / day" stroke="#f59e0b" strokeWidth={2.5} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {utilityFilter !== "electricity" && (
            <Card>
              <CardHeader>
                <CardTitle>Average Daily Water Usage (Litres/day)</CardTitle>
                <CardDescription>
                  Modeled per person: {formatNumber(waterInvSum.litresPerOccupantPerDay, 0)} L/member/day
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="waterDailyLitres" name="Litres / day" stroke="#0ea5e9" strokeWidth={2.5} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Budget vs Actual vs Forecast ({currency})</CardTitle>
              <CardDescription>Latest closed bill and active cycle projection against target</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budgetVsActual}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="budget" name="Budget" fill="#94a3b8" isAnimationActive={false} />
                  <Bar dataKey="actual" name="Last Actual Bill" fill="#059669" isAnimationActive={false} />
                  <Bar dataKey="forecast" name="Next Forecast" fill="#f59e0b" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Unexplained Electricity Consumption Trend (kWh)</CardTitle>
              <CardDescription>Actual billed kWh minus current modeled inventory</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="unexplainedElecKwh" name="Actual − Modeled (kWh)" fill="#8b5cf6" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Room-Based Energy Share (kWh)</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={elecInvSum.byRoom.map((r) => ({ name: r.roomName, value: Number(r.totalKwh.toFixed(1)) }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={76}
                    isAnimationActive={false}
                  >
                    {elecInvSum.byRoom.map((_, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Water Activity Share (m³)</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={waterInvSum.items.map((w) => ({ name: w.name, value: Number(w.totalCubicMetres.toFixed(2)) }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={76}
                    isAnimationActive={false}
                  >
                    {waterInvSum.items.map((_, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
