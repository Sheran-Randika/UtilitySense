"use client";

import React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Edit, Trash2, Calculator, History } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { calculateApplianceConsumption } from "@/engines/electricityConsumption";
import { calculateApplianceReplacementPayback } from "@/engines/simulation";
import { PageHeader, ConfirmDialog, notify, EmptyState } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatNumber } from "@/utils/formatters";
import { formatShortDate } from "@/utils/dates";

export function ApplianceDetailPage() {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : undefined;
  const router = useRouter();
  const {
    household,
    appliances,
    applianceHistory,
    rooms,
    tariffVersions,
    userSettings,
    derived
  } = useHouseholdData();

  const appliance = appliances.find((a) => a.id === id);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  // Replacement & Investment Planner state (Section 23)
  const [replacementWatts, setReplacementWatts] = React.useState(
    appliance ? String(Math.round(appliance.ratedWatts * 0.5)) : "50"
  );
  const [replacementStandbyWatts, setReplacementStandbyWatts] = React.useState("0");
  const [purchasePrice, setPurchasePrice] = React.useState("45000");
  const [installationCost, setInstallationCost] = React.useState("0");
  const [monthlyMaintenance, setMonthlyMaintenance] = React.useState("0");

  if (!appliance || !household || !derived) {
    return (
      <EmptyState
        icon={<History className="h-8 w-8" />}
        title="Appliance not found"
        description="It may have been removed or belongs to another household."
        action={<Button onClick={() => router.push("/appliances")}>Back to Appliances</Button>}
      />
    );
  }

  const currency = household.currency;
  const room = rooms.find((r) => r.id === appliance.roomId);
  const { currentWindow, elecTariffPlanId, electricitySummary } = derived;
  const itemMetrics = electricitySummary.items.find((i) => i.applianceId === appliance.id);
  const calc = calculateApplianceConsumption(
    appliance,
    currentWindow.startDate,
    currentWindow.endDate,
    30
  );

  const history = applianceHistory
    .filter((h) => h.applianceId === appliance.id)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  const payback = calculateApplianceReplacementPayback({
    existingAppliance: appliance,
    allHouseholdAppliances: appliances,
    replacementWatts: Math.max(0, Number(replacementWatts) || 0),
    replacementStandbyWatts: Math.max(0, Number(replacementStandbyWatts) || 0),
    purchasePriceLkr: Math.max(0, Number(purchasePrice) || 0),
    installationCostLkr: Math.max(0, Number(installationCost) || 0),
    expectedMonthlyMaintenanceLkr: Math.max(0, Number(monthlyMaintenance) || 0),
    periodStart: currentWindow.startDate,
    periodEnd: currentWindow.endDate,
    electricityTariffVersions: tariffVersions,
    electricityTariffPlanId: elecTariffPlanId,
    includeTaxes: userSettings?.includeElectricitySsclByDefault ?? true
  });

  const handleDelete = async () => {
    await db.appliances.delete(appliance.id);
    notify("Appliance removed", `${appliance.name} deleted from active inventory.`);
    router.push("/appliances");
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageHeader
        title={appliance.name}
        subtitle={`${appliance.category.replace(/_/g, " ")} · ${room?.name ?? "Unassigned room"} · Qty ${appliance.quantity}`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => router.push("/appliances")}>
              <ArrowLeft className="h-4 w-4" /> All Appliances
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/appliances/${appliance.id}/edit`}>
                <Edit className="h-4 w-4" /> Edit
              </Link>
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Daily Consumption</p>
            <p className="text-lg font-bold tabular-nums mt-1">{formatNumber(calc.dailyKwh, 3)} kWh</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">30-Day Estimate</p>
            <p className="text-lg font-bold tabular-nums mt-1">{formatNumber(calc.monthly30DayKwh, 2)} kWh</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Annual Estimate</p>
            <p className="text-lg font-bold tabular-nums mt-1">{formatNumber(calc.annualKwh, 1)} kWh</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Household Share</p>
            <p className="text-lg font-bold tabular-nums mt-1">
              {itemMetrics ? `${itemMetrics.sharePercent.toFixed(1)}%` : "0%"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Consumption Parameters & Cost Attribution</CardTitle>
          <CardDescription>{calc.assumptionSummary}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl border p-3 space-y-1">
            <p className="text-xs text-muted-foreground">Allocated Energy Cost (proportional share)</p>
            <p className="font-bold text-base tabular-nums">
              {formatCurrency(itemMetrics?.allocatedEnergyCost ?? 0, currency)}
            </p>
          </div>
          <div className="rounded-xl border p-3 space-y-1">
            <p className="text-xs text-muted-foreground">Marginal Bill Savings if Turned Off</p>
            <p className="font-bold text-base tabular-nums text-emerald-600">
              {formatCurrency(itemMetrics?.marginalSavingsIfRemoved ?? 0, currency)}
            </p>
          </div>
          <div className="sm:col-span-2 text-xs text-muted-foreground space-y-1">
            <p>
              Mode: <strong>{appliance.calculationMode.replace(/_/g, " ")}</strong> · Rated{" "}
              {appliance.ratedWatts}W · Standby {appliance.standbyWatts}W · Duty cycle{" "}
              {(appliance.schedule.dutyCycle * 100).toFixed(1)}% · Active from {formatShortDate(appliance.effectiveFrom)}
            </p>
            {appliance.notes && <p>Notes: {appliance.notes}</p>}
          </div>
        </CardContent>
      </Card>

      {/* Appliance Replacement & Investment Planner (Section 23) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-emerald-600" />
            Appliance Replacement & Investment Planner
          </CardTitle>
          <CardDescription>
            Compare keeping "{appliance.name}" against purchasing a higher-efficiency replacement using your full household tariff schedule.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rep-watts">Replacement Power (W)</Label>
              <Input
                id="rep-watts"
                type="number"
                min="0"
                value={replacementWatts}
                onChange={(e) => setReplacementWatts(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-standby">Replacement Standby (W)</Label>
              <Input
                id="rep-standby"
                type="number"
                min="0"
                value={replacementStandbyWatts}
                onChange={(e) => setReplacementStandbyWatts(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-price">Purchase Price ({currency})</Label>
              <Input
                id="rep-price"
                type="number"
                min="0"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-install">Installation Cost ({currency})</Label>
              <Input
                id="rep-install"
                type="number"
                min="0"
                value={installationCost}
                onChange={(e) => setInstallationCost(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-maint">Expected Maintenance / Month ({currency})</Label>
              <Input
                id="rep-maint"
                type="number"
                min="0"
                value={monthlyMaintenance}
                onChange={(e) => setMonthlyMaintenance(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-muted/50 p-4">
            <div>
              <p className="text-xs text-muted-foreground">Monthly Energy Saved</p>
              <p className="text-base font-bold tabular-nums">
                {formatNumber(payback.monthlyKwhSaved, 1)} kWh
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Monthly Bill Savings</p>
              <p className="text-base font-bold tabular-nums text-emerald-600">
                {formatCurrency(payback.monthlyCostSavingsLkr, currency)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Annual Est. Savings</p>
              <p className="text-base font-bold tabular-nums">
                {formatCurrency(payback.annualSavingsLkr, currency)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Simple Payback</p>
              <p className="text-base font-bold tabular-nums">
                {payback.simplePaybackMonths !== null
                  ? `${payback.simplePaybackMonths.toFixed(1)} months (${(payback.simplePaybackMonths / 12).toFixed(1)} yrs)`
                  : "No payback"}
              </p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{payback.message}</p>
        </CardContent>
      </Card>

      {/* Effective-Dated History */}
      <Card>
        <CardHeader>
          <CardTitle>Change History (Historical Preservation)</CardTitle>
          <CardDescription>
            Previous wattage and schedule assumptions are preserved so historical snapshots remain intact.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No historical edits recorded yet.</p>
          ) : (
            history.map((h) => (
              <div key={h.id} className="rounded-xl border p-3 text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-medium">{h.changeReason}</span>
                  <p className="text-muted-foreground">
                    Was: {h.snapshotState.ratedWatts}W · {h.snapshotState.schedule.dailyOperatingHours}h/day · Qty {h.snapshotState.quantity}
                  </p>
                </div>
                <Badge variant="muted">Effective {formatShortDate(h.effectiveFrom)}</Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete appliance?"
        description="Removing this appliance deletes it from future inventory estimates."
        confirmLabel="Delete Appliance"
        onConfirm={handleDelete}
      />
    </div>
  );
}
