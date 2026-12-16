"use client";

import React from "react";
import { ChevronDown, Calculator } from "lucide-react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { DATA_SOURCE_META } from "@/engines/dataQuality";
import { DataSourceClass } from "@/types/models";
import { EvidenceClass } from "@/engines/rootCause";
import { cn } from "@/lib/utils";

/** Validated categorical slots (fixed order, never cycled). Light-mode steps. */
export const CATEGORICAL = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#6a4ce2"];
export const OTHER_COLOR = "#9ca3af";
export const ELECTRICITY_COLOR = "#f59e0b";
export const WATER_COLOR = "#0ea5e9";

export function SourceBadge({ source, className }: { source: DataSourceClass; className?: string }) {
  const meta = DATA_SOURCE_META[source];
  return (
    <Badge variant={meta.tone} className={className} title={meta.label}>
      {meta.short}
    </Badge>
  );
}

export function EvidenceBadge({ kind }: { kind: EvidenceClass }) {
  const map = {
    confirmed: { label: "Confirmed", variant: "success" as const },
    estimated: { label: "Estimated", variant: "warning" as const },
    possible: { label: "Possible", variant: "muted" as const }
  };
  return <Badge variant={map[kind].variant}>{map[kind].label}</Badge>;
}

export function QualityBadge({ rating }: { rating: "high" | "medium" | "low" }) {
  const v = rating === "high" ? "success" : rating === "medium" ? "warning" : "destructive";
  return <Badge variant={v}>{rating === "high" ? "High" : rating === "medium" ? "Medium" : "Low"} reliability</Badge>;
}

/** Expandable calculation explanation. Uses native <details> so it works without JS state. */
export function Explain({ title = "How this was calculated", children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <details className={cn("group rounded-xl border bg-muted/30 text-xs", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 font-medium text-muted-foreground min-h-[40px]">
        <Calculator className="h-3.5 w-3.5 shrink-0" />
        <span className="flex-1">{title}</span>
        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-3 pb-3 pt-1 space-y-1.5 text-muted-foreground leading-relaxed">{children}</div>
    </details>
  );
}

/** Horizontal single-series bar ranking + labelled values (the labels double as the table view). */
export function HBarRanking({
  rows,
  color,
  valueFormatter,
  height
}: {
  rows: Array<{ name: string; value: number }>;
  color: string;
  valueFormatter: (v: number) => string;
  height?: number;
}) {
  const data = rows.filter((r) => r.value > 0);
  if (data.length === 0) return <p className="text-sm text-muted-foreground py-6 text-center">No consumption to rank yet.</p>;
  const h = height ?? Math.max(140, data.length * 34 + 16);
  return (
    <div style={{ height: h }} className="w-full">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 4 }} barCategoryGap={6}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="name"
            width={110}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
            tickFormatter={(v: string) => (v.length > 16 ? `${v.slice(0, 15)}…` : v)}
          />
          <Tooltip
            cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
            formatter={(v: number) => [valueFormatter(v), ""]}
            contentStyle={{ borderRadius: 12, fontSize: 12, background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }}
          />
          <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Donut with legend list. Folds beyond 6 slices into "Other". */
export function DonutBreakdown({
  rows,
  valueFormatter,
  centerLabel
}: {
  rows: Array<{ name: string; value: number }>;
  valueFormatter: (v: number) => string;
  centerLabel?: string;
}) {
  const positive = rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const total = positive.reduce((s, r) => s + r.value, 0);
  if (total <= 0) return <p className="text-sm text-muted-foreground py-6 text-center">No data for this period.</p>;
  const head = positive.slice(0, CATEGORICAL.length);
  const rest = positive.slice(CATEGORICAL.length);
  const data = rest.length ? [...head, { name: "Other", value: rest.reduce((s, r) => s + r.value, 0) }] : head;
  const colorOf = (i: number, name: string) => (name === "Other" && rest.length ? OTHER_COLOR : CATEGORICAL[i]);
  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="95%" stroke="hsl(var(--card))" strokeWidth={2} paddingAngle={0}>
              {data.map((d, i) => (
                <Cell key={d.name} fill={colorOf(i, d.name)} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v: number, n: string) => [`${valueFormatter(v)} (${((v / total) * 100).toFixed(1)}%)`, n]}
              contentStyle={{ borderRadius: 12, fontSize: 12, background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }}
            />
          </PieChart>
        </ResponsiveContainer>
        {centerLabel && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center">
            <span className="text-xs font-semibold leading-tight px-6">{centerLabel}</span>
          </div>
        )}
      </div>
      <ul className="w-full space-y-1.5 text-xs">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: colorOf(i, d.name) }} aria-hidden />
            <span className="flex-1 truncate">{d.name}</span>
            <span className="tabular-nums text-muted-foreground">{valueFormatter(d.value)}</span>
            <span className="tabular-nums w-12 text-right font-medium">{((d.value / total) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Thin labelled share bar used in ranked lists. */
export function ShareBar({ percent, color }: { percent: number; color: string }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden" aria-hidden>
      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, percent))}%`, background: color }} />
    </div>
  );
}

export const CATEGORY_LABEL = (c: string) => c.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());

/** Horizontal strip of investigation tools shown at the top of the utility overview pages. */
export function UtilityToolStrip({ links }: { links: Array<{ href: string; label: string }> }) {
  return (
    <nav aria-label="Investigation tools" className="-mx-3 px-3 sm:mx-0 sm:px-0 flex gap-2 overflow-x-auto pb-1 mb-4">
      {links.map((l) => (
        <a
          key={l.href}
          href={l.href}
          className="shrink-0 rounded-full border bg-card px-3.5 min-h-[38px] inline-flex items-center text-xs font-medium hover:border-primary/60"
        >
          {l.label}
        </a>
      ))}
    </nav>
  );
}
