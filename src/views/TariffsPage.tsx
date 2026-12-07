"use client";

import React from "react";
import { Scale, Calculator, ExternalLink, Plus } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { calculateWaterBill } from "@/engines/waterTariff";
import { PageHeader, DataProvenanceBadge, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { formatCurrency, generateId } from "@/utils/formatters";
import { formatShortDate, nowIso, todayIso } from "@/utils/dates";

export function TariffsPage() {
  const { household, tariffPlans, tariffVersions } = useHouseholdData();
  const [selectedPlanId, setSelectedPlanId] = React.useState(tariffPlans[0]?.id ?? "plan_ceb_domestic");
  const [sandboxUnits, setSandboxUnits] = React.useState("150");
  const [sandboxStart, setSandboxStart] = React.useState("2026-06-01");
  const [sandboxEnd, setSandboxEnd] = React.useState("2026-07-01");
  const [includeTaxes, setIncludeTaxes] = React.useState(true);
  const [customOpen, setCustomOpen] = React.useState(false);

  // Custom flat/2-tier tariff creator
  const [customName, setCustomName] = React.useState("Custom Residential Tariff");
  const [customUtility, setCustomUtility] = React.useState<"electricity" | "water">("electricity");
  const [customRate1, setCustomRate1] = React.useState("25");
  const [customFixed, setCustomFixed] = React.useState("500");
  const [customTaxPct, setCustomTaxPct] = React.useState("2.5");

  const currency = household?.currency ?? "LKR";
  const selectedPlan = tariffPlans.find((p) => p.id === selectedPlanId) ?? tariffPlans[0];
  const planVersions = tariffVersions
    .filter((v) => v.tariffPlanId === (selectedPlan?.id ?? ""))
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));

  let sandboxResult:
    | { kind: "electricity"; res: ReturnType<typeof calculateElectricityBill> }
    | { kind: "water"; res: ReturnType<typeof calculateWaterBill> }
    | null = null;
  let sandboxErr = "";

  if (selectedPlan) {
    try {
      const unitsVal = Math.max(0, Number(sandboxUnits) || 0);
      if (selectedPlan.utilityType === "electricity") {
        sandboxResult = {
          kind: "electricity",
          res: calculateElectricityBill({
            units: unitsVal,
            startDate: sandboxStart,
            endDate: sandboxEnd,
            versions: tariffVersions,
            tariffPlanId: selectedPlan.id,
            includeTaxes
          })
        };
      } else {
        sandboxResult = {
          kind: "water",
          res: calculateWaterBill({
            unitsM3: unitsVal,
            startDate: sandboxStart,
            endDate: sandboxEnd,
            versions: tariffVersions,
            tariffPlanId: selectedPlan.id,
            includeVat: includeTaxes
          })
        };
      }
    } catch (err) {
      sandboxErr = err instanceof Error ? err.message : "Calculation error";
    }
  }

  const handleCreateCustomTariff = async (e: React.FormEvent) => {
    e.preventDefault();
    const ts = nowIso();
    const planId = generateId("plan_custom");
    const verId = generateId("tv_custom");

    await db.transaction("rw", [db.tariffPlans, db.tariffVersions], async () => {
      await db.tariffPlans.put({
        id: planId,
        providerId: "custom",
        providerName: "Custom Provider",
        utilityType: customUtility,
        categoryCode: "Custom",
        name: customName.trim(),
        currency: household?.currency ?? "LKR",
        isDefault: false,
        isCustom: true,
        createdAt: ts,
        updatedAt: ts
      });

      await db.tariffVersions.put({
        id: verId,
        tariffPlanId: planId,
        versionLabel: `${customName.trim()} (Custom User Tariff)`,
        effectiveDate: todayIso(),
        standardBillingDays: 30,
        prorationMode: customUtility === "electricity" ? "floor_30_day" : "exact_ratio",
        prorateFixedCharge: customUtility === "water",
        scheduleBands: [
          {
            id: "band_custom",
            name: "Custom Single Rate",
            minTotalUnits: 0,
            maxTotalUnits: null,
            blocks: [
              {
                id: "b1",
                label: "All Units",
                fromUnit: 0,
                toUnit: null,
                ratePerUnit: Math.max(0, Number(customRate1) || 0),
                fixedCharge: Math.max(0, Number(customFixed) || 0)
              }
            ]
          }
        ],
        taxRules: [
          {
            id: "tax_custom",
            name: `Tax (${customTaxPct}%)`,
            ratePercent: Math.max(0, Number(customTaxPct) || 0),
            appliesTo: customUtility === "electricity" ? "energy_and_fixed" : "usage_and_service_and_sewerage",
            enabledByDefault: Number(customTaxPct) > 0
          }
        ],
        lastVerifiedDate: todayIso(),
        verificationStatus: "custom",
        createdAt: ts,
        updatedAt: ts
      });
    });

    setSelectedPlanId(planId);
    setCustomOpen(false);
    notify("Custom tariff created", `${customName.trim()} is now selectable in accounts and calculator.`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tariff Management & Official Calculator"
        subtitle="Version-controlled PUCSL electricity & NWSDB water schedules with effective dates, source verification, and custom overrides."
        actions={
          <Button size="sm" onClick={() => setCustomOpen(true)}>
            <Plus className="h-4 w-4" /> Create Custom Tariff
          </Button>
        }
      />

      {/* Plan Selector + Live Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-emerald-600" />
              Interactive Tariff Sandbox
            </CardTitle>
            <CardDescription>
              Test billing days, proration, threshold crossings (60 & 180 kWh), and revision-date crossings.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="tar-plan">Tariff Plan</Label>
              <SelectNative
                id="tar-plan"
                value={selectedPlan?.id ?? ""}
                onChange={(e) => setSelectedPlanId(e.target.value)}
              >
                {tariffPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.utilityType})
                  </option>
                ))}
              </SelectNative>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="tar-units">
                  Units ({selectedPlan?.utilityType === "electricity" ? "kWh" : "m³"})
                </Label>
                <Input
                  id="tar-units"
                  type="number"
                  step="0.1"
                  min="0"
                  value={sandboxUnits}
                  onChange={(e) => setSandboxUnits(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tar-start">Period Start</Label>
                <Input
                  id="tar-start"
                  type="date"
                  value={sandboxStart}
                  onChange={(e) => setSandboxStart(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tar-end">Period End</Label>
                <Input
                  id="tar-end"
                  type="date"
                  value={sandboxEnd}
                  onChange={(e) => setSandboxEnd(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border p-3">
              <div>
                <p className="text-xs sm:text-sm font-medium">
                  Include Statutory Taxes ({selectedPlan?.utilityType === "electricity" ? "2.5% SSCL" : "18% VAT"})
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Turn off to compare directly with PUCSL pre-tax web calculator
                </p>
              </div>
              <Switch checked={includeTaxes} onCheckedChange={setIncludeTaxes} />
            </div>

            {sandboxErr && <p className="text-xs text-destructive">{sandboxErr}</p>}

            {sandboxResult && (
              <div className="rounded-xl border p-3 space-y-2 bg-muted/30 text-xs sm:text-sm">
                <div className="flex justify-between font-medium">
                  <span>Billing Days:</span>
                  <span>{sandboxResult.res.billingDays} days</span>
                </div>
                <div className="flex justify-between">
                  <span>{sandboxResult.kind === "electricity" ? "Energy Charge:" : "Usage Charge:"}</span>
                  <span className="tabular-nums">
                    {formatCurrency(
                      sandboxResult.kind === "electricity"
                        ? sandboxResult.res.energyCharge
                        : sandboxResult.res.usageCharge,
                      currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{sandboxResult.kind === "electricity" ? "Fixed Charge:" : "Service Charge:"}</span>
                  <span className="tabular-nums">
                    {formatCurrency(
                      sandboxResult.kind === "electricity"
                        ? sandboxResult.res.fixedCharge
                        : sandboxResult.res.serviceCharge,
                      currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Taxes / Levies:</span>
                  <span className="tabular-nums">
                    {formatCurrency(
                      sandboxResult.kind === "electricity"
                        ? sandboxResult.res.taxesAndLevies
                        : sandboxResult.res.vatAmount,
                      currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between border-t pt-2 font-bold text-base">
                  <span>Total Calculated Bill:</span>
                  <span className="tabular-nums text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(sandboxResult.res.totalBill, currency)}
                  </span>
                </div>
                {sandboxResult.kind === "electricity" && sandboxResult.res.crossedTariffRevision && (
                  <Badge variant="warning">Cross-Revision Period Prorated Automatically</Badge>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-emerald-600" />
              Version History & Official Verification
            </CardTitle>
            <CardDescription>
              Historical rates preserved cleanly for past billing periods.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 max-h-[460px] overflow-y-auto">
            {planVersions.map((ver) => (
              <div key={ver.id} className="rounded-xl border p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold text-sm">{ver.versionLabel}</p>
                  <DataProvenanceBadge
                    kind={ver.verificationStatus === "verified" ? "verified" : "illustrative"}
                  />
                </div>
                <p className="text-muted-foreground">
                  Effective: <strong>{formatShortDate(ver.effectiveDate)}</strong>
                  {ver.expiryDate ? ` – ${formatShortDate(ver.expiryDate)}` : " – Active"}
                  {ver.lastVerifiedDate && ` · Last verified ${formatShortDate(ver.lastVerifiedDate)}`}
                </p>
                {ver.sourceCitation && <p className="text-muted-foreground">{ver.sourceCitation}</p>}
                {ver.notes && <p className="text-muted-foreground italic">{ver.notes}</p>}
                {ver.sourceUrl && (
                  <a
                    href={ver.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary underline"
                  >
                    Official Source <ExternalLink className="h-3 w-3" />
                  </a>
                )}

                <Tabs defaultValue="blocks" className="pt-1">
                  <TabsList className="h-8 min-h-[32px]">
                    <TabsTrigger value="blocks" className="text-xs">
                      Rate Table
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="blocks" className="space-y-1.5">
                    {ver.scheduleBands.map((band) => (
                      <div key={band.id} className="rounded-lg bg-muted/40 p-2">
                        <p className="font-semibold mb-1">{band.name}</p>
                        {band.blocks.map((b) => (
                          <div key={b.id} className="flex justify-between text-[11px]">
                            <span>{b.label}</span>
                            <span className="tabular-nums">
                              {formatCurrency(b.ratePerUnit, currency)}/unit · Fixed {formatCurrency(b.fixedCharge, currency)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                    {ver.touRates && (
                      <div className="rounded-lg bg-muted/40 p-2 text-[11px] space-y-0.5">
                        <div>Peak (18:30–22:30): {formatCurrency(ver.touRates.peakRate, currency)}/kWh</div>
                        <div>Day (05:30–18:30): {formatCurrency(ver.touRates.dayRate, currency)}/kWh</div>
                        <div>Off-Peak (22:30–05:30): {formatCurrency(ver.touRates.offPeakRate, currency)}/kWh</div>
                        <div>Fixed: {formatCurrency(ver.touRates.fixedCharge, currency)}/mo</div>
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Custom Tariff Plan</DialogTitle>
            <DialogDescription>
              Configure a manual flat or custom-tax tariff for another region, apartment meter, or solar net plan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCustomTariff} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="ct-name">Plan Name</Label>
              <Input id="ct-name" value={customName} onChange={(e) => setCustomName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-util">Utility Type</Label>
              <SelectNative
                id="ct-util"
                value={customUtility}
                onChange={(e) => setCustomUtility(e.target.value as "electricity" | "water")}
              >
                <option value="electricity">Electricity</option>
                <option value="water">Water</option>
              </SelectNative>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="ct-rate">Unit Rate</Label>
                <Input id="ct-rate" type="number" step="0.01" value={customRate1} onChange={(e) => setCustomRate1(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ct-fixed">Fixed Charge</Label>
                <Input id="ct-fixed" type="number" step="1" value={customFixed} onChange={(e) => setCustomFixed(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ct-tax">Tax %</Label>
                <Input id="ct-tax" type="number" step="0.1" value={customTaxPct} onChange={(e) => setCustomTaxPct(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCustomOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Custom Tariff</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
