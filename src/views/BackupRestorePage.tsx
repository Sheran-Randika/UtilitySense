"use client";

import React from "react";
import { useRouter } from "next/navigation";
import {
  DatabaseBackup,
  Download,
  Upload,
  Trash2,
  AlertTriangle,
  Crown,
  RefreshCw,
  Database
} from "lucide-react";
import { storageRepository } from "@/repositories/storageAdapter";
import {
  checkBackendHealth,
  pullBundleFromBackend,
  pushBundleToBackend,
  subscribeSyncState,
  type SyncSnapshotState
} from "@/services/backendSync";
import { useEntitlements } from "@/services/entitlements";
import { useAppStore } from "@/store/useAppStore";
import { PageHeader, ConfirmDialog, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ExportBundle } from "@/types/models";
import { todayIso } from "@/utils/dates";

export function BackupRestorePage() {
  const router = useRouter();
  const { setActiveHouseholdId } = useAppStore();
  const entitlements = useEntitlements();

  const [parsedBundle, setParsedBundle] = React.useState<ExportBundle | null>(null);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = React.useState(false);
  const [wipeConfirmOpen, setWipeConfirmOpen] = React.useState(false);
  const [syncState, setSyncState] = React.useState<SyncSnapshotState>({ status: "idle" });
  const [syncBusy, setSyncBusy] = React.useState(false);

  React.useEffect(() => {
    const unsub = subscribeSyncState(setSyncState);
    void checkBackendHealth(true);
    return unsub;
  }, []);

  const handleExportBackup = async () => {
    const bundle = await storageRepository.exportFullBundle();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `utilitysense-backup-${todayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify("Full JSON backup exported", "Includes all bills, appliances, water activities, meters, tariffs, and settings.");
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(String(reader.result)) as ExportBundle;
        if (!json?.data || typeof json.schemaVersion !== "number") {
          throw new Error("Invalid backup structure");
        }
        setParsedBundle(json);
        notify("Backup file validated", "Review counts below and confirm restore.");
      } catch {
        notify("Invalid backup JSON", "Please select a valid UtilitySense backup file.", "error");
        setParsedBundle(null);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = async () => {
    if (!parsedBundle) return;
    const { importedRecords } = await storageRepository.importBundle(parsedBundle, "replace");
    const firstHh = parsedBundle.data.households?.[0]?.id ?? null;
    setActiveHouseholdId(firstHh);
    setParsedBundle(null);
    notify("Backup restored", `Imported ${importedRecords} local records cleanly.`);
    router.push("/dashboard");
  };

  const handleWipeAll = async () => {
    await storageRepository.clearAllHouseholdData();
    setActiveHouseholdId(null);
    notify("All household data erased");
    router.push("/onboarding");
  };

  const handleBackendPush = async () => {
    setSyncBusy(true);
    try {
      const res = await pushBundleToBackend();
      if (!res.ok) {
        notify("Neon API unavailable", res.error ?? "Check DATABASE_URL configuration.", "error");
        return;
      }
      await checkBackendHealth(true);
      notify("Saved to Neon", "All households, bills, appliances, meters & payments synced to Neon Postgres.");
    } finally {
      setSyncBusy(false);
    }
  };

  const handleBackendPull = async () => {
    setSyncBusy(true);
    try {
      const res = await pullBundleFromBackend();
      if (!res.ok) {
        notify("Neon restore failed", res.error ?? "Unable to load from Neon Postgres.", "error");
        return;
      }
      if (!res.importedRecords) {
        notify("Neon snapshot empty", "Save data to Neon first before restoring.", "info");
        return;
      }
      notify("Restored from Neon", `Loaded ${res.importedRecords} records from Neon Postgres.`);
      router.push("/dashboard");
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageHeader
        title="Data Backup, Neon Sync & Restore"
        subtitle="Your household workspace caches offline in IndexedDB and synchronizes directly with Neon PostgreSQL & Cloudinary."
        actions={
          <Button size="sm" variant="outline" onClick={() => router.push("/pricing")}>
            <Crown className="h-4 w-4 text-amber-500" />
            {entitlements.definition.name}
          </Button>
        }
      />

      {/* Neon PostgreSQL Persistence Card */}
      <Card className="border-emerald-500/25">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5 text-emerald-600" /> Neon PostgreSQL & Cloudinary Sync
              </CardTitle>
              <CardDescription>
                Saves normalized PostgreSQL tables (<code>households</code>, <code>bills</code>, <code>appliances</code>,{" "}
                <code>water_activities</code>, <code>meter_readings</code>, <code>payments</code>) in Neon, with
                receipt images hosted on Cloudinary.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={syncState.health?.ok ? "success" : "muted"}>
                {syncState.health?.ok ? "Neon Connected" : "Neon Offline"}
              </Badge>
              <Badge variant={syncState.health?.cloudinaryConfigured ? "success" : "outline"}>
                {syncState.health?.cloudinaryConfigured ? "Cloudinary Ready" : "Cloudinary Unset"}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-xs sm:text-sm">
          {syncState.health?.ok ? (
            <>
              <div className="rounded-xl border bg-muted/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  Engine: <code>{syncState.health.version ?? "Neon PostgreSQL"}</code>
                </span>
                {syncState.lastSyncedAt && (
                  <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                    Last synced: {syncState.lastSyncedAt.slice(0, 19).replace("T", " ")}
                  </span>
                )}
              </div>

              {syncState.health.counts && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                  {[
                    ["Households", syncState.health.counts.households],
                    ["Bills", syncState.health.counts.bills],
                    ["Appliances", syncState.health.counts.appliances],
                    ["Water Acts", syncState.health.counts.water_activities],
                    ["Readings", syncState.health.counts.meter_readings]
                  ].map(([lbl, val]) => (
                    <div key={String(lbl)} className="rounded-xl border p-2 bg-card">
                      <p className="text-[11px] text-muted-foreground">{lbl}</p>
                      <p className="font-bold tabular-nums">{val ?? 0}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={handleBackendPush} disabled={syncBusy}>
                  <RefreshCw className="h-3.5 w-3.5" /> Save All to Neon Now
                </Button>
                <Button size="sm" variant="outline" onClick={handleBackendPull} disabled={syncBusy}>
                  <Download className="h-3.5 w-3.5" /> Restore from Neon
                </Button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border bg-muted/30 p-3 space-y-2 text-xs text-muted-foreground">
              <p>
                Neon PostgreSQL API (<code>/api/health</code>) is unavailable or <code>DATABASE_URL</code> is not set in{" "}
                <code>.env.local</code> / Vercel Environment Variables.
              </p>
              <Button size="sm" variant="outline" onClick={() => checkBackendHealth(true)}>
                <RefreshCw className="h-3.5 w-3.5" /> Re-check Neon Connection
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="h-5 w-5 text-emerald-600" /> Export Local Backup
            </CardTitle>
            <CardDescription>
              Downloads a complete JSON snapshot of all households, bills, attachments, appliances, meters, and custom tariffs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={handleExportBackup} className="w-full">
              <DatabaseBackup className="h-4 w-4" /> Download Full JSON Backup
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-sky-600" /> Restore from Backup
            </CardTitle>
            <CardDescription>
              Validate and restore a previously exported UtilitySense JSON archive.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="backup-file">Select Backup JSON File</Label>
              <Input id="backup-file" type="file" accept="application/json,.json" onChange={handleFileSelect} />
            </div>

            {parsedBundle && (
              <div className="rounded-xl border p-3 bg-muted/40 text-xs space-y-2">
                <p className="font-semibold">
                  Backup Ready ({parsedBundle.data.households.length} households, {parsedBundle.data.bills.length} bills,{" "}
                  {parsedBundle.data.appliances.length} appliances)
                </p>
                <Button size="sm" onClick={() => setRestoreConfirmOpen(true)}>
                  Restore & Replace Local Data
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Safe Destructive Controls */}
      <Card className="border-red-200 dark:border-red-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" /> Data Deletion Controls
          </CardTitle>
          <CardDescription>
            Destructive actions always require explicit confirmation. Export a backup before clearing data.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button variant="destructive" onClick={() => setWipeConfirmOpen(true)}>
            <Trash2 className="h-4 w-4" /> Delete All Household Data
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={restoreConfirmOpen}
        onOpenChange={setRestoreConfirmOpen}
        title="Restore backup and replace current local data?"
        description="Current local household tables will be replaced with the contents of your backup file."
        confirmLabel="Restore Backup"
        destructive={false}
        onConfirm={handleConfirmRestore}
      />

      <ConfirmDialog
        open={wipeConfirmOpen}
        onOpenChange={setWipeConfirmOpen}
        title="Permanently delete ALL household records?"
        description="This removes every household, bill, attachment, appliance, water activity, and meter reading stored in this browser."
        confirmLabel="Delete Everything"
        onConfirm={handleWipeAll}
      />
    </div>
  );
}
