"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Cpu, Plus, Search, Zap, PowerOff } from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { PageHeader, EmptyState, StatCard } from "@/components/shared/CommonUI";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, SelectNative } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatNumber } from "@/utils/formatters";

export function AppliancesPage() {
  const router = useRouter();
  const { household, appliances, rooms, derived } = useHouseholdData();
  const [query, setQuery] = React.useState("");
  const [roomFilter, setRoomFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("active");

  const currency = household?.currency ?? "LKR";
  const summary = derived?.electricitySummary;
  const itemLookup = new Map(summary?.items.map((i) => [i.applianceId, i]) ?? []);
  const roomLookup = new Map(rooms.map((r) => [r.id, r.name]));

  const filtered = appliances
    .filter((a) => (statusFilter === "all" ? true : statusFilter === "active" ? a.isActive : !a.isActive))
    .filter((a) => (roomFilter === "all" ? true : (a.roomId ?? "unassigned") === roomFilter))
    .filter((a) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.brand ?? "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const ka = itemLookup.get(a.id)?.monthly30DayKwh ?? 0;
      const kb = itemLookup.get(b.id)?.monthly30DayKwh ?? 0;
      return kb - ka;
    });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Electrical Appliance Inventory"
        subtitle="Ranked by daily & monthly energy consumption, contribution share, and allocated energy cost."
        actions={
          <Button variant="electricity" size="sm" asChild>
            <Link href="/appliances/new">
              <Plus className="h-4 w-4" /> Add Appliance
            </Link>
          </Button>
        }
      />

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard
            tone="electricity"
            title="Total Modeled Load"
            value={`${formatNumber(summary.totalPeriodKwh, 1)} kWh`}
            subvalue={`${formatNumber(summary.dailyAverageKwh, 2)} kWh/day`}
            icon={<Zap className="h-5 w-5" />}
          />
          <StatCard
            title="Active Running Energy"
            value={`${formatNumber(summary.totalRunningKwh, 1)} kWh`}
            subvalue="Excludes off-hour standby power"
            icon={<Cpu className="h-5 w-5" />}
          />
          <StatCard
            title="Continuous Standby Draw"
            value={`${formatNumber(summary.totalStandbyKwh, 2)} kWh`}
            subvalue="Calculated only during non-operating hours"
            icon={<PowerOff className="h-5 w-5" />}
          />
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search appliances"
            className="pl-9"
            placeholder="Search appliances by name, brand, or category..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <SelectNative
          aria-label="Filter by room"
          className="sm:w-44"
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
          aria-label="Filter by active status"
          className="sm:w-36"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </SelectNative>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Cpu className="h-8 w-8 text-amber-500" />}
          title="No appliances found"
          description="Add bulbs, fans, fridge, AC, and other household devices from our preset library or enter custom measurements."
          action={
            <Button variant="electricity" onClick={() => router.push("/appliances/new")}>
              <Plus className="h-4 w-4" /> Add Appliance
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((app, idx) => {
            const metrics = itemLookup.get(app.id);
            const roomName = app.roomId ? roomLookup.get(app.roomId) : "Unassigned";
            return (
              <Link key={app.id} href={`/appliances/${app.id}`} className="block">
                <Card className="hover:border-amber-400/70 transition-colors">
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="muted" className="tabular-nums">
                          #{idx + 1}
                        </Badge>
                        <p className="font-semibold text-sm sm:text-base truncate">{app.name}</p>
                        {app.quantity > 1 && <Badge variant="electricity">×{app.quantity}</Badge>}
                        {!app.isActive && <Badge variant="muted">Inactive</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {roomName} · {app.ratedWatts}W rated · {app.schedule.dailyOperatingHours}h/day ·{" "}
                        {app.schedule.operatingDaysPerWeek}d/wk
                        {app.standbyWatts > 0 && ` · ${app.standbyWatts}W standby`}
                      </p>
                      {metrics && (
                        <p className="text-xs text-muted-foreground">
                          {metrics.assumptionSummary}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-3 sm:flex sm:items-center gap-4 border-t sm:border-t-0 pt-2.5 sm:pt-0 shrink-0 text-left sm:text-right">
                      <div>
                        <p className="text-[11px] text-muted-foreground">Daily</p>
                        <p className="text-sm font-semibold tabular-nums">
                          {formatNumber(metrics?.dailyKwh ?? 0, 2)} kWh
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted-foreground">30d Est.</p>
                        <p className="text-sm font-bold tabular-nums">
                          {formatNumber(metrics?.monthly30DayKwh ?? 0, 1)} kWh
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted-foreground">
                          {metrics ? `${metrics.sharePercent.toFixed(1)}% share` : "Cost"}
                        </p>
                        <p className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                          {formatCurrency(metrics?.allocatedEnergyCost ?? 0, currency)}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
