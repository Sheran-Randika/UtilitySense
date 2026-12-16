"use client";

import Link from "next/link";
import { CheckCircle2, Circle, Droplets, ShieldQuestion, Zap } from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { EmptyState, PageHeader, SkeletonCard } from "@/components/shared/CommonUI";
import { QualityBadge, ShareBar } from "@/components/shared/InvestigationUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DATA_SOURCE_META, QualityIssue, UtilityQualitySummary } from "@/engines/dataQuality";
import { formatNumber } from "@/utils/formatters";

export function DataQualityPage() {
  const data = useHouseholdData();
  if (data.loading) return <SkeletonCard />;
  const d = data.derived;
  if (!d) return <EmptyState icon={<ShieldQuestion className="h-8 w-8" />} title="No household yet" description="Complete onboarding first." />;

  const { currentWindow } = d;
  const readingsInPeriod = (u: "electricity" | "water") =>
    data.meterReadings.filter((r) => r.utilityType === u && r.readingDateTime.slice(0, 10) >= currentWindow.startDate && r.readingDateTime.slice(0, 10) < currentWindow.endDate).length;

  const checklist: Array<{ done: boolean; label: string; href: string }> = [
    { done: data.rooms.length > 0, label: "Rooms set up", href: "/rooms" },
    { done: data.appliances.some((a) => a.isActive), label: "Electrical appliances registered", href: "/appliances/new" },
    { done: data.waterActivities.some((a) => a.isActive), label: "Water activities registered", href: "/water-activities/new" },
    { done: d.electricityBills.length > 0, label: "At least one electricity bill", href: "/electricity/bills/new" },
    { done: d.waterBills.length > 0, label: "At least one water bill", href: "/water/bills/new" },
    { done: d.electricityBills.length > 1 || d.waterBills.length > 1, label: "Two bills of the same utility (for comparisons)", href: "/electricity/bills/new" },
    { done: readingsInPeriod("electricity") >= 2, label: "Two or more electricity meter readings this period", href: "/meters/new" },
    { done: readingsInPeriod("water") >= 2, label: "Two or more water meter readings this period", href: "/meters/new" },
    { done: data.applianceMeasurements.length > 0, label: "At least one appliance measured", href: "/measure" },
    { done: data.waterFlowMeasurements.length > 0, label: "At least one tap/shower flow measured", href: "/measure?tab=water" },
    { done: data.applianceUsageLogs.length > 0 || data.waterActivityLogs.length > 0, label: "Actual usage logged", href: "/usage-log" }
  ];

  const ei = d.latestElectricityInvestigation;
  const wi = d.latestWaterInvestigation;

  return (
    <div className="space-y-4">
      <PageHeader title="Estimate accuracy & unexplained use" subtitle="How much of each estimate is measured versus assumed, and what to improve first." />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <QualityCard title="Electricity" icon={<Zap className="h-4 w-4 text-amber-500" />} q={d.electricityQuality} unit="kWh" />
        <QualityCard title="Water" icon={<Droplets className="h-4 w-4 text-sky-500" />} q={d.waterQuality} unit="L" />
      </div>

      {(ei || wi) && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Unexplained consumption on the latest bills</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-2">
            {ei && (
              <p>
                <Zap className="inline h-3.5 w-3.5 text-amber-500" /> {ei.unexplainedUnits >= 0 ? `${formatNumber(ei.unexplainedUnits, 1)} kWh not explained` : `Overestimated by ${formatNumber(-ei.unexplainedUnits, 1)} kWh`} ({formatNumber(ei.coveragePercent, 0)}% accounted).{" "}
                <Link className="text-primary hover:underline" href="/investigate?utility=electricity">Investigate</Link>
              </p>
            )}
            {wi && (
              <p>
                <Droplets className="inline h-3.5 w-3.5 text-sky-500" /> {wi.unexplainedLitres >= 0 ? `${formatNumber(wi.unexplainedLitres, 0)} L not explained` : `Overestimated by ${formatNumber(-wi.unexplainedLitres, 0)} L`} ({formatNumber(wi.coveragePercent, 0)}% accounted). Unexplained water is not a confirmed leak.{" "}
                <Link className="text-primary hover:underline" href="/investigate?utility=water">Investigate</Link> · <Link className="text-primary hover:underline" href="/leak-detection">No-use meter test</Link>
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <IssueList title="Appliance inputs to improve" issues={d.applianceIssues} />
        <IssueList title="Water activity inputs to improve" issues={d.waterIssues} />
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Data completeness</CardTitle>
          <CardDescription>{checklist.filter((c) => c.done).length} of {checklist.length} complete</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm">
            {checklist.map((c) => (
              <li key={c.label}>
                <Link href={c.href} className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-muted min-h-[40px]">
                  {c.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> : <Circle className="h-4 w-4 text-muted-foreground shrink-0" />}
                  <span className={c.done ? "text-muted-foreground" : ""}>{c.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Source classifications</CardTitle></CardHeader>
        <CardContent>
          <ul className="text-sm space-y-1">
            {Object.entries(DATA_SOURCE_META).map(([k, m]) => (
              <li key={k} className="flex justify-between gap-2"><span>{m.label}</span><span className="text-muted-foreground tabular-nums">reliability weight {formatNumber(m.reliability * 100, 0)}%</span></li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground mt-2">Only utility meter readings measure household consumption directly. Appliance and activity figures are estimates unless measured or logged.</p>
        </CardContent>
      </Card>
    </div>
  );
}

function QualityCard({ title, icon, q, unit }: { title: string; icon: React.ReactNode; q: UtilityQualitySummary; unit: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">{icon} {title}</CardTitle>
          <QualityBadge rating={q.rating} />
        </div>
        <CardDescription>
          Source reliability {formatNumber(q.reliabilityPercent, 0)}% · inputs complete {formatNumber(q.completenessPercent, 0)}%
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {q.sourceShares.length === 0 ? (
          <p className="text-sm text-muted-foreground">No estimated consumption yet.</p>
        ) : (
          q.sourceShares.map((s) => (
            <div key={s.source} className="space-y-0.5">
              <div className="flex justify-between text-xs">
                <span>{s.label}</span>
                <span className="tabular-nums text-muted-foreground">{formatNumber(s.amount, unit === "L" ? 0 : 1)} {unit} · {formatNumber(s.sharePercent, 0)}%</span>
              </div>
              <ShareBar percent={s.sharePercent} color={DATA_SOURCE_META[s.source].reliability >= 0.7 ? "#059669" : DATA_SOURCE_META[s.source].reliability >= 0.45 ? "#f59e0b" : "#ef4444"} />
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function IssueList({ title, issues }: { title: string; issues: QualityIssue[] }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {issues.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing flagged.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {issues.slice(0, 15).map((i, idx) => (
              <li key={`${i.entityId}_${idx}`} className="flex gap-2">
                <Badge variant={i.severity === "high" ? "destructive" : i.severity === "medium" ? "warning" : "muted"} className="h-fit shrink-0">{i.severity}</Badge>
                <div>
                  <p>{i.href ? <Link href={i.href} className="font-medium hover:underline">{i.entityName}</Link> : i.entityName}: {i.issue}</p>
                  <p className="text-xs text-muted-foreground">{i.suggestion}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
