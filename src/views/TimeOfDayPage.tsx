"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Clock3 } from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import {
  EmptyState,
  PageHeader,
  SkeletonCard,
} from "@/components/shared/CommonUI";
import {
  ELECTRICITY_COLOR,
  Explain,
} from "@/components/shared/InvestigationUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TIME_BANDS } from "@/engines/schedule";
import { diffDays, formatShortDate } from "@/utils/dates";
import { formatNumber } from "@/utils/formatters";

export function TimeOfDayPage() {
  const data = useHouseholdData();
  const d = data.derived;

  const measured = useMemo(() => {
    const smart = data.meterReadings
      .filter(
        (r) =>
          r.utilityType === "electricity" && r.source === "smart_meter_import",
      )
      .sort((a, b) => a.readingDateTime.localeCompare(b.readingDateTime));
    const intervals: Array<{
      from: string;
      to: string;
      kwh: number;
      hours: number;
    }> = [];
    for (let i = 1; i < smart.length; i++) {
      const prev = smart[i - 1];
      const cur = smart[i];
      if (prev.meterId !== cur.meterId || cur.value < prev.value) continue;
      const hours =
        (new Date(cur.readingDateTime).getTime() -
          new Date(prev.readingDateTime).getTime()) /
        3_600_000;
      if (hours > 0 && hours <= 24)
        intervals.push({
          from: prev.readingDateTime,
          to: cur.readingDateTime,
          kwh: cur.value - prev.value,
          hours,
        });
    }
    return intervals.slice(-48);
  }, [data.meterReadings]);

  if (data.loading) return <SkeletonCard />;
  if (!d)
    return (
      <EmptyState
        icon={<Clock3 className="h-8 w-8" />}
        title="No household yet"
        description="Complete onboarding first."
      />
    );

  const ce = d.currentElectricity;
  const days = Math.max(1, diffDays(ce.periodStart, ce.periodEnd));
  const chart = TIME_BANDS.map((b) => ({
    name: `${b.label} ${b.range}`,
    short: b.label,
    perDay: ce.bands[b.key] / days,
    perHour: ce.bands[b.key] / days / b.hours,
  }));
  const runningItems = ce.items.filter((i) => i.runningKwh > 0);
  const assumed = runningItems.filter(
    (i) => i.bandSource === "assumed_profile" || i.bandSource === "mixed",
  );
  const hourlyReady = runningItems.length > 0 && assumed.length === 0;
  const peak = d.peakBand;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Electricity by time of day"
        subtitle={`Estimated from appliance schedules · ${formatShortDate(ce.periodStart)} – ${formatShortDate(ce.periodEnd)}`}
      />

      {ce.totalKwh <= 0 ? (
        <EmptyState
          icon={<Clock3 className="h-8 w-8" />}
          title="No schedule data yet"
          description="Add appliances with usage schedules to see when electricity is used."
        />
      ) : (
        <>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Average kWh per hour in each period (estimated)
              </CardTitle>
              <CardDescription>
                Compared per hour because the periods have different lengths.
                The CEB/LECO time-of-use peak is 18:30–22:30.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-56">
                <ResponsiveContainer>
                  <BarChart
                    data={chart}
                    margin={{ top: 8, right: 8, bottom: 4, left: 0 }}
                  >
                    <XAxis
                      dataKey="short"
                      tickLine={false}
                      axisLine={false}
                      tick={{
                        fontSize: 11,
                        fill: "hsl(var(--muted-foreground))",
                      }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{
                        fontSize: 11,
                        fill: "hsl(var(--muted-foreground))",
                      }}
                      width={44}
                      tickFormatter={(v: number) => formatNumber(v, 2)}
                    />
                    <Tooltip
                      cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                      formatter={(v: number) => [
                        `${formatNumber(v, 3)} kWh/h`,
                        "Estimated",
                      ]}
                      labelFormatter={(_, p) =>
                        (p?.[0]?.payload?.name as string) ?? ""
                      }
                      contentStyle={{
                        borderRadius: 12,
                        fontSize: 12,
                        background: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                      }}
                    />
                    <Bar
                      dataKey="perHour"
                      fill={ELECTRICITY_COLOR}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={48}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-xs">
                {chart.map((c, i) => (
                  <div key={c.short} className="rounded-lg border p-2">
                    <p className="font-medium">{c.name}</p>
                    <p className="tabular-nums">
                      {formatNumber(c.perDay, 2)} kWh/day
                    </p>
                    <p className="tabular-nums text-muted-foreground">
                      {formatNumber(
                        (ce.bands[TIME_BANDS[i].key] / ce.totalKwh) * 100,
                        0,
                      )}
                      % of total
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {peak && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Likely peak:{" "}
                  {TIME_BANDS.find((b) => b.key === peak.band)!.label}
                </CardTitle>
                <CardDescription>
                  Appliances expected to run then, from your schedules:
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="text-sm space-y-1">
                  {peak.topAppliances.map((a) => (
                    <li key={a.applianceId} className="flex justify-between">
                      <Link
                        href={`/appliances/${a.applianceId}`}
                        className="hover:underline"
                      >
                        {a.name}
                      </Link>
                      <span className="tabular-nums text-muted-foreground">
                        {formatNumber(a.kwh, 1)} kWh in period
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Per appliance</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-b">
                    <th className="text-left p-2 font-medium">Appliance</th>
                    {TIME_BANDS.map((b) => (
                      <th key={b.key} className="text-right p-2 font-medium">
                        {b.label}
                      </th>
                    ))}
                    <th className="text-left p-2 font-medium">Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {runningItems.map((i) => (
                    <tr key={i.applianceId} className="border-b last:border-0">
                      <td className="p-2">{i.name}</td>
                      {TIME_BANDS.map((b) => (
                        <td key={b.key} className="p-2 text-right tabular-nums">
                          {formatNumber(i.bands[b.key], 1)}
                        </td>
                      ))}
                      <td className="p-2">
                        <Badge
                          variant={
                            i.bandSource === "user_schedule"
                              ? "success"
                              : i.bandSource === "continuous"
                                ? "water"
                                : "warning"
                          }
                        >
                          {i.bandSource === "user_schedule"
                            ? "Your schedule"
                            : i.bandSource === "continuous"
                              ? "Runs 24 h"
                              : "Assumed profile"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Hourly estimates</CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-2">
              {hourlyReady ? (
                <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {chart.map((c) => (
                    <li key={c.short} className="rounded-lg border p-2">
                      {c.name}:{" "}
                      <span className="tabular-nums font-medium">
                        {formatNumber(c.perHour, 3)} kWh each hour
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">
                  Hourly estimates are hidden because {assumed.length}{" "}
                  appliance(s) use an assumed time-of-day profile rather than
                  your own. Add time-of-day hours to these appliances:{" "}
                  {assumed
                    .slice(0, 5)
                    .map((a) => a.name)
                    .join(", ")}
                  {assumed.length > 5 ? "…" : ""}.
                </p>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            Measured smart-meter intervals
          </CardTitle>
          <CardDescription>
            Actual measurements, shown separately from appliance-based
            estimates.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {measured.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No smart-meter readings imported. Meter readings with the source
              “Smart meter import” and less than 24 h apart appear here.
            </p>
          ) : (
            <ul className="text-xs space-y-1">
              {measured.map((m) => (
                <li key={m.from} className="flex justify-between">
                  <span>
                    {new Date(m.from).toLocaleString()}{" "}
                    {new Date(m.to).toLocaleTimeString()}
                  </span>
                  <span className="tabular-nums">
                    {formatNumber(m.kwh, 2)} kWh (
                    {formatNumber(m.kwh / m.hours, 2)} kWh/h)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Explain title="How time-of-day estimates are made">
        <p>
          Periods: morning 06–12, afternoon 12–18, evening 18–22, night 22–06.
        </p>
        <p>
          Running energy is split by the hours you set for each period. Without
          them, a typical profile for the appliance type is assumed (e.g.,
          lights mostly evening and night) and labelled “Assumed profile”.
          Standby and 24-hour appliances are spread evenly across the day.
        </p>
        <p>These are estimates from schedules, not measurements.</p>
      </Explain>
    </div>
  );
}
