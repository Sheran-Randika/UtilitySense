import React from "react";
import {
  DatabaseBackup,
  Download,
  Upload,
  Cloud,
  Trash2,
  AlertTriangle,
  LogIn,
  LogOut,
  Crown,
  RefreshCw,
  Mail,
  Database
} from "lucide-react";
import { storageRepository } from "@/repositories/storageAdapter";
import {
  checkMysqlHealth,
  pullBundleFromMysql,
  pushBundleToMysql,
  subscribeMysqlSyncState,
  type MysqlSyncSnapshotState
} from "@/services/mysqlSync";
import {
  fetchCloudSubscription,
  getCloudSessionInfo,
  isSupabaseConfigured,
  pullHouseholdSnapshotFromCloud,
  signInCloudWithMagicLink,
  signInCloudWithPassword,
  signOutFromCloud,
  signUpCloudWithPassword,
  syncHouseholdSnapshotToCloud,
  type CloudSessionInfo,
  type SyncStatusResult
} from "@/services/supabaseSync";
import { useEntitlements } from "@/services/entitlements";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { useAppStore } from "@/store/useAppStore";
import { PageHeader, ConfirmDialog, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ExportBundle } from "@/types/models";
import { todayIso } from "@/utils/dates";
import { useNavigate } from "react-router-dom";

export function BackupRestorePage() {
  const navigate = useNavigate();
  const { household } = useHouseholdData();
  const { setActiveHouseholdId, setCloudVerifiedEntitlement } = useAppStore();
  const entitlements = useEntitlements();

  const [parsedBundle, setParsedBundle] = React.useState<ExportBundle | null>(null);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = React.useState(false);
  const [wipeConfirmOpen, setWipeConfirmOpen] = React.useState(false);
  const [clearDemoConfirmOpen, setClearDemoConfirmOpen] = React.useState(false);
  const [syncStatus, setSyncStatus] = React.useState<SyncStatusResult | null>(null);

  const [cloudSession, setCloudSession] = React.useState<CloudSessionInfo>({
    configured: isSupabaseConfigured(),
    signedIn: false,
    userId: null,
    email: null
  });
  const [authEmail, setAuthEmail] = React.useState("");
  const [authPassword, setAuthPassword] = React.useState("");
  const [authBusy, setAuthBusy] = React.useState(false);
  const [mysqlState, setMysqlState] = React.useState<MysqlSyncSnapshotState>({ status: "idle" });
  const [mysqlBusy, setMysqlBusy] = React.useState(false);

  React.useEffect(() => {
    const unsub = subscribeMysqlSyncState(setMysqlState);
    void checkMysqlHealth(true);
    return unsub;
  }, []);

  const refreshCloudState = React.useCallback(async () => {
    const info = await getCloudSessionInfo();
    setCloudSession(info);
    if (info.signedIn && info.userId) {
      const sub = await fetchCloudSubscription(info.userId);
      setCloudVerifiedEntitlement(sub.tier, info.email);
    } else {
      setCloudVerifiedEntitlement(null, null);
    }
  }, [setCloudVerifiedEntitlement]);

  React.useEffect(() => {
    refreshCloudState();
  }, [refreshCloudState]);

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
    navigate("/");
  };

  const handleClearDemo = async () => {
    await storageRepository.clearDemoRecords();
    if (household?.isDemo) setActiveHouseholdId(null);
    notify("Demo data removed");
    navigate("/onboarding");
  };

  const handleWipeAll = async () => {
    await storageRepository.clearAllHouseholdData();
    setActiveHouseholdId(null);
    notify("All household data erased");
    navigate("/onboarding");
  };

  const handleCloudSync = async () => {
    if (!household) return;
    const res = await syncHouseholdSnapshotToCloud(household.id);
    setSyncStatus(res);
    notify("Sync status", res.message, res.status === "synced" ? "success" : "info");
  };

  const handleCloudPull = async () => {
    if (!household) return;
    const res = await pullHouseholdSnapshotFromCloud(household.id);
    if (!res.ok) {
      notify("Cloud restore failed", res.error ?? "Unable to fetch cloud snapshot.", "error");
      return;
    }
    notify("Cloud snapshot restored", `Imported ${res.importedRecords ?? 0} records cleanly.`);
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim() || !authPassword) return;
    setAuthBusy(true);
    try {
      const res = await signInCloudWithPassword(authEmail.trim(), authPassword);
      if (!res.ok) {
        notify("Sign in failed", res.error ?? "Check email/password.", "error");
        return;
      }
      await refreshCloudState();
      notify("Signed in to Cloud Sync", `Authenticated as ${res.email ?? authEmail}.`);
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordSignUp = async () => {
    if (!authEmail.trim() || authPassword.length < 6) {
      notify("Enter email & 6+ char password", "Password must be at least 6 characters.", "error");
      return;
    }
    setAuthBusy(true);
    try {
      const res = await signUpCloudWithPassword(authEmail.trim(), authPassword);
      if (!res.ok) {
        notify("Sign up failed", res.error ?? "Unable to register.", "error");
        return;
      }
      await refreshCloudState();
      notify("Cloud account created", res.message ?? "Ready to sync.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleMagicLink = async () => {
    if (!authEmail.trim()) {
      notify("Email required", "Enter your email for a passwordless magic sign-in link.", "error");
      return;
    }
    setAuthBusy(true);
    try {
      const res = await signInCloudWithMagicLink(authEmail.trim());
      if (!res.ok) {
        notify("Magic link error", res.error ?? "Failed to send magic link.", "error");
        return;
      }
      notify("Magic link sent", "Check your inbox and open the link on this device.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutFromCloud();
    await refreshCloudState();
    setSyncStatus(null);
    notify("Signed out of cloud sync", "All local IndexedDB household records remain safely on your device.");
  };

  const handleMysqlPush = async () => {
    setMysqlBusy(true);
    try {
      const res = await pushBundleToMysql();
      if (!res.ok) {
        notify("MySQL API unavailable", res.error ?? "Start backend with npm run dev:mysql.", "error");
        return;
      }
      await checkMysqlHealth(true);
      notify("Saved to MySQL", "All households, bills, appliances, meters & payments synced to utilitysense database.");
    } finally {
      setMysqlBusy(false);
    }
  };

  const handleMysqlPull = async () => {
    setMysqlBusy(true);
    try {
      const res = await pullBundleFromMysql();
      if (!res.ok) {
        notify("MySQL restore failed", res.error ?? "Unable to load from MySQL.", "error");
        return;
      }
      if (!res.importedRecords) {
        notify("MySQL snapshot empty", "Save data to MySQL first before restoring.", "info");
        return;
      }
      notify("Restored from MySQL", `Loaded ${res.importedRecords} records from utilitysense database.`);
      navigate("/");
    } finally {
      setMysqlBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageHeader
        title="Data Backup, Cloud Auth & Pro Sync"
        subtitle="Your data lives offline-first in IndexedDB and syncs automatically to local MySQL when the backend is running."
        actions={
          <Button size="sm" variant="outline" onClick={() => navigate("/pricing")}>
            <Crown className="h-4 w-4 text-amber-500" />
            {entitlements.definition.name}
          </Button>
        }
      />

      {/* Local MySQL Database Persistence Card */}
      <Card className="border-emerald-500/25">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5 text-emerald-600" /> Local MySQL Database Persistence
              </CardTitle>
              <CardDescription>
                Saves normalized SQL tables (<code>households</code>, <code>bills</code>, <code>appliances</code>,{" "}
                <code>water_activities</code>, <code>meter_readings</code>, <code>payments</code>) inside MySQL
                database <code>utilitysense</code>.
              </CardDescription>
            </div>
            <Badge variant={mysqlState.health?.ok ? "success" : "muted"}>
              {mysqlState.health?.ok
                ? `Connected · MySQL ${mysqlState.health.version ?? ""}`
                : "API Offline"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-xs sm:text-sm">
          {mysqlState.health?.ok ? (
            <>
              <div className="rounded-xl border bg-muted/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  Target: <code>{mysqlState.health.host}:{mysqlState.health.port}/{mysqlState.health.database}</code>
                </span>
                {mysqlState.lastSyncedAt && (
                  <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                    Last synced: {mysqlState.lastSyncedAt.slice(0, 19).replace("T", " ")}
                  </span>
                )}
              </div>

              {mysqlState.health.counts && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                  {[
                    ["Households", mysqlState.health.counts.households],
                    ["Bills", mysqlState.health.counts.bills],
                    ["Appliances", mysqlState.health.counts.appliances],
                    ["Water Acts", mysqlState.health.counts.water_activities],
                    ["Readings", mysqlState.health.counts.meter_readings]
                  ].map(([lbl, val]) => (
                    <div key={String(lbl)} className="rounded-xl border p-2 bg-card">
                      <p className="text-[11px] text-muted-foreground">{lbl}</p>
                      <p className="font-bold tabular-nums">{val ?? 0}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={handleMysqlPush} disabled={mysqlBusy}>
                  <RefreshCw className="h-3.5 w-3.5" /> Save All to MySQL Now
                </Button>
                <Button size="sm" variant="outline" onClick={handleMysqlPull} disabled={mysqlBusy}>
                  <Download className="h-3.5 w-3.5" /> Restore from MySQL
                </Button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border bg-muted/30 p-3 space-y-2 text-xs text-muted-foreground">
              <p>
                MySQL backend API (<code>/api/health</code>) is not currently active. Run{" "}
                <code>npm run dev:mysql</code> to connect to MySQL (<code>127.0.0.1:3306/utilitysense</code>),
                the Express API (<code>:4000</code>), and the frontend together.
              </p>
              <Button size="sm" variant="outline" onClick={() => checkMysqlHealth(true)}>
                <RefreshCw className="h-3.5 w-3.5" /> Re-check MySQL Connection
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

      {/* Optional Supabase Cloud Authentication, Subscription & Sync */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Cloud className="h-5 w-5 text-emerald-600" /> Optional Cloud Account, Pro Plan & Sync
              </CardTitle>
              <CardDescription>
                UtilitySense works 100% locally without login. Sign in only when enabling Supabase cross-device sync or verifying Pro entitlements.
              </CardDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge variant={cloudSession.configured ? "success" : "muted"}>
                {cloudSession.configured ? (cloudSession.signedIn ? "Signed In" : "Configured") : "Offline-Only"}
              </Badge>
              <Badge variant={entitlements.tier === "free" ? "outline" : "success"}>
                {entitlements.definition.name}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-xs sm:text-sm">
          <div className="rounded-xl border bg-muted/30 p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium text-xs">Anonymous Personalization Device ID</p>
              <code className="text-[11px] text-muted-foreground break-all">{entitlements.deviceId}</code>
            </div>
            <Button size="sm" variant="outline" onClick={() => navigate("/pricing")}>
              <Crown className="h-3.5 w-3.5 text-amber-500" /> Plans & Pro Preview
            </Button>
          </div>

          {!cloudSession.configured ? (
            <p className="text-muted-foreground text-xs leading-relaxed">
              Supabase environment variables (<code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>) are not set. See <code>supabase/schema.sql</code> (includes RLS-protected <code>households</code>, <code>household_backups</code>, and SELECT-only <code>subscriptions</code>) and <code>.env.example</code> to enable cloud login and optional Pro billing.
            </p>
          ) : !cloudSession.signedIn ? (
            <form onSubmit={handlePasswordSignIn} className="space-y-3 rounded-xl border p-4 bg-muted/20">
              <p className="font-semibold text-sm flex items-center gap-1.5">
                <LogIn className="h-4 w-4 text-emerald-600" /> Sign In or Create Cloud Account
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="cloud-email">Email</Label>
                  <Input
                    id="cloud-email"
                    type="email"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cloud-password">Password (or use Magic Link)</Label>
                  <Input
                    id="cloud-password"
                    type="password"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" disabled={authBusy}>
                  <LogIn className="h-4 w-4" /> Sign In
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={authBusy} onClick={handlePasswordSignUp}>
                  Create Account
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={authBusy} onClick={handleMagicLink}>
                  <Mail className="h-4 w-4" /> Email Magic Link
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2 bg-emerald-500/5">
                <div>
                  <p className="font-semibold text-sm">{cloudSession.email}</p>
                  <p className="text-xs text-muted-foreground">
                    Verified Plan: <strong>{entitlements.definition.name}</strong>
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={handleSignOut}>
                  <LogOut className="h-4 w-4" /> Sign Out
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={handleCloudSync} disabled={!household}>
                  <RefreshCw className="h-4 w-4" /> Push Snapshot to Cloud
                </Button>
                <Button variant="outline" onClick={handleCloudPull} disabled={!household}>
                  <Download className="h-4 w-4" /> Pull & Restore from Cloud
                </Button>
              </div>
              {syncStatus && <p className="text-xs text-muted-foreground">{syncStatus.message}</p>}
            </div>
          )}
        </CardContent>
      </Card>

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
          <Button variant="outline" onClick={() => setClearDemoConfirmOpen(true)}>
            Clear Demo Records Only
          </Button>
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
        open={clearDemoConfirmOpen}
        onOpenChange={setClearDemoConfirmOpen}
        title="Clear demonstration data?"
        description="Removes only sample Demo records while keeping any real household profiles."
        confirmLabel="Clear Demo"
        onConfirm={handleClearDemo}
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
