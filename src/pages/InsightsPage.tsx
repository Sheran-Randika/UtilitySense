import React from "react";
import { Link } from "react-router-dom";
import { Lightbulb, AlertTriangle, CheckCircle2, Info, ArrowRight, Scale, EyeOff, RotateCcw } from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { useAppStore } from "@/store/useAppStore";
import { PageHeader, EmptyState, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatNumber } from "@/utils/formatters";
import { formatShortDate } from "@/utils/dates";

export function InsightsPage() {
  const { household, derived } = useHouseholdData();
  const { personalFocus, dismissedInsightIds, dismissInsight, resetDismissedInsights } = useAppStore();
  const [filter, setFilter] = React.useState<"all" | "electricity" | "water">("all");

  if (!household || !derived) {
    return (
      <EmptyState
        icon={<Lightbulb className="h-8 w-8" />}
        title="No household data"
        description="Set up a household or load Demo Mode to generate explainable bill and consumption insights."
      />
    );
  }

  const currency = household.currency;
  const { insights, electricityReconciliation, waterReconciliation } = derived;
  const hiddenCount = insights.filter((i) => dismissedInsightIds.includes(i.id)).length;
  const visibleInsights = insights
    .filter((i) => !dismissedInsightIds.includes(i.id))
    .filter((i) => (filter === "all" ? true : i.utilityType === filter || i.utilityType === "both"))
    .sort((a, b) => {
      if (personalFocus === "efficiency") {
        if (a.utilityType === "electricity" && b.utilityType !== "electricity") return -1;
        if (b.utilityType === "electricity" && a.utilityType !== "electricity") return 1;
      } else if (personalFocus === "water_safety") {
        if (a.utilityType === "water" && b.utilityType !== "water") return -1;
        if (b.utilityType === "water" && a.utilityType !== "water") return 1;
      } else if (personalFocus === "cost") {
        return (b.financialImpactLkr ?? 0) - (a.financialImpactLkr ?? 0);
      }
      return 0;
    });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Smart Insights · Why is my bill high?"
        subtitle="Rule-based explanations separating daily consumption, billing days, tariff slabs, fixed charges, and arrears."
        actions={
          <div className="flex flex-wrap gap-1.5">
            {hiddenCount > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  resetDismissedInsights();
                  notify("Restored dismissed insights");
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Show {hiddenCount} dismissed
              </Button>
            )}
            {(["all", "electricity", "water"] as const).map((f) => (
              <Button
                key={f}
                size="sm"
                variant={filter === f ? "default" : "outline"}
                onClick={() => setFilter(f)}
                className="capitalize"
              >
                {f}
              </Button>
            ))}
          </div>
        }
      />

      {/* Consumption Reconciliation Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[electricityReconciliation, waterReconciliation].map((rec) => {
          const isElec = rec.utilityType === "electricity";
          const unit = isElec ? "kWh" : "m³";
          return (
            <Card key={rec.utilityType}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 capitalize">
                      <Scale className={`h-4 w-4 ${isElec ? "text-amber-500" : "text-sky-500"}`} />
                      {rec.utilityType} Consumption Reconciliation
                    </CardTitle>
                    <CardDescription>
                      {formatShortDate(rec.periodStart)} – {formatShortDate(rec.periodEnd)}
                    </CardDescription>
                  </div>
                  <Badge variant={rec.confidence === "high" ? "success" : "muted"}>
                    {rec.confidence} confidence
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-muted/50 p-2.5">
                    <p className="text-[11px] text-muted-foreground">Actual</p>
                    <p className="text-sm sm:text-base font-bold tabular-nums">
                      {formatNumber(rec.actualUnits, isElec ? 1 : 2)} {unit}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/50 p-2.5">
                    <p className="text-[11px] text-muted-foreground">Modeled</p>
                    <p className="text-sm sm:text-base font-bold tabular-nums">
                      {formatNumber(rec.estimatedUnits, isElec ? 1 : 2)} {unit}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/50 p-2.5">
                    <p className="text-[11px] text-muted-foreground">Explained</p>
                    <p className="text-sm sm:text-base font-bold tabular-nums">
                      {rec.coveragePercent.toFixed(0)}%
                    </p>
                  </div>
                </div>
                <p className="text-xs sm:text-sm font-medium">{rec.explanation}</p>
                {rec.possibleFactors.length > 0 && (
                  <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-0.5">
                    {rec.possibleFactors.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Generated Insights List */}
      {visibleInsights.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-8 w-8 text-emerald-600" />}
          title="No unusual findings yet"
          description="As you log more bills, meter readings, appliances, and household events, explainable insights will appear here without guessing."
        />
      ) : (
        <div className="space-y-3">
          {visibleInsights.map((ins) => (
            <Card key={ins.id}>
              <CardContent className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {ins.severity === "critical" ? (
                      <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
                    ) : ins.severity === "warning" ? (
                      <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <Info className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <h3 className="font-semibold text-sm sm:text-base">{ins.title}</h3>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        <Badge
                          variant={
                            ins.utilityType === "electricity"
                              ? "electricity"
                              : ins.utilityType === "water"
                                ? "water"
                                : "default"
                          }
                        >
                          {ins.utilityType}
                        </Badge>
                        <Badge variant="outline" className="capitalize">
                          {ins.statusLabel}
                        </Badge>
                        <Badge variant="muted" className="capitalize">
                          {ins.confidence} confidence
                        </Badge>
                      </div>
                    </div>
                  </div>
                  {ins.financialImpactLkr !== undefined && (
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-muted-foreground">Est. Impact</p>
                      <p className="text-sm font-bold tabular-nums">
                        {formatCurrency(ins.financialImpactLkr, currency)}
                      </p>
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-muted/40 p-3 text-xs space-y-1.5">
                  <p>
                    <strong>Supporting Data:</strong> {ins.supportingData}
                  </p>
                  <p>
                    <strong>Calculation / Reasoning:</strong> {ins.reasoning}
                  </p>
                  <p>
                    <strong>Possible Cause:</strong> {ins.possibleCause}
                  </p>
                  <p className="text-emerald-700 dark:text-emerald-300">
                    <strong>Recommended Action:</strong> {ins.recommendedAction}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-xs text-muted-foreground"
                    onClick={() => {
                      dismissInsight(ins.id);
                      notify("Insight muted for this browser", "Restore anytime in Insights or App Settings.");
                    }}
                  >
                    <EyeOff className="h-3.5 w-3.5" /> Dismiss
                  </Button>
                  {ins.relatedEntityType === "appliance" && ins.relatedEntityId && (
                    <Button variant="ghost" size="sm" asChild>
                      <Link to={`/appliances/${ins.relatedEntityId}`}>
                        Inspect Appliance <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
