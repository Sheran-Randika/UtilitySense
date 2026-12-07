import { db } from "@/database/db";
import { storageRepository } from "@/repositories/storageAdapter";
import { useAppStore } from "@/store/useAppStore";
import type { ExportBundle } from "@/types/models";

export interface MysqlHealthInfo {
  ok: boolean;
  engine?: string;
  version?: string;
  host?: string;
  port?: number;
  database?: string;
  counts?: Record<string, number>;
  error?: string;
}

export interface MysqlSyncSnapshotState {
  status: "idle" | "syncing" | "synced" | "offline" | "error";
  lastSyncedAt?: string;
  health?: MysqlHealthInfo;
  message?: string;
}

const OFFLINE_CACHE_KEY = "utilitysense_mysql_offline";

function readCachedOffline(): boolean {
  try {
    return typeof sessionStorage !== "undefined" && sessionStorage.getItem(OFFLINE_CACHE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCachedOffline(offline: boolean): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    if (offline) sessionStorage.setItem(OFFLINE_CACHE_KEY, "1");
    else sessionStorage.removeItem(OFFLINE_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

let hooksInstalled = false;
let suppressAutoPush = false;
let backendReachable: boolean | null = readCachedOffline() ? false : null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let currentState: MysqlSyncSnapshotState = { status: "idle" };
const listeners = new Set<(state: MysqlSyncSnapshotState) => void>();

function emitState(patch: Partial<MysqlSyncSnapshotState>) {
  currentState = { ...currentState, ...patch };
  for (const fn of listeners) fn(currentState);
}

export function subscribeMysqlSyncState(
  listener: (state: MysqlSyncSnapshotState) => void
): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => listeners.delete(listener);
}

async function fetchJsonWithTimeout(url: string, init?: RequestInit, timeoutMs = 2500) {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { status: 0, ok: false, json: { ok: false, offline: true, error: "Browser offline" } };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    if (text) {
      try {
        json = JSON.parse(text) as Record<string, unknown>;
      } catch {
        // Ignore non-JSON error responses (e.g., offline proxy 502)
      }
    }
    return { status: res.status, ok: res.ok, json };
  } finally {
    clearTimeout(timer);
  }
}

function getAuthHeaders(): Record<string, string> {
  const session = useAppStore.getState().authSession;
  if (session?.provider === "mysql" && session.token) {
    return { Authorization: `Bearer ${session.token}` };
  }
  return {};
}

export async function checkMysqlHealth(force = false): Promise<MysqlHealthInfo> {
  if (!force && backendReachable === false) {
    return currentState.health ?? { ok: false, error: "MySQL API server not running" };
  }
  try {
    const { ok, json } = await fetchJsonWithTimeout("/api/health", undefined, 1800);
    if (!ok || json.ok !== true) {
      backendReachable = false;
      writeCachedOffline(true);
      const errMsg = String(json.error ?? "MySQL API server not running");
      emitState({ status: "offline", health: { ok: false, error: errMsg } });
      return { ok: false, error: errMsg };
    }
    backendReachable = true;
    writeCachedOffline(false);
    const health = json as unknown as MysqlHealthInfo;
    emitState({ status: currentState.lastSyncedAt ? "synced" : "idle", health });
    return health;
  } catch {
    backendReachable = false;
    writeCachedOffline(true);
    emitState({ status: "offline", health: { ok: false, error: "MySQL API server not running" } });
    return { ok: false, error: "MySQL API server not running" };
  }
}

export async function pushBundleToMysql(): Promise<{
  ok: boolean;
  syncedAt?: string;
  counts?: Record<string, number>;
  error?: string;
}> {
  try {
    emitState({ status: "syncing" });
    const bundle = await storageRepository.exportFullBundle();
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/sync/push",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ bundle })
      },
      6000
    );

    if (!ok || json.ok !== true) {
      const errMsg = String(json.error ?? "MySQL API unavailable");
      emitState({ status: "offline", message: errMsg });
      return { ok: false, error: errMsg };
    }

    const syncedAt = String(json.syncedAt ?? new Date().toISOString());
    const counts = (json.counts ?? {}) as Record<string, number>;
    emitState({
      status: "synced",
      lastSyncedAt: syncedAt,
      health: currentState.health ? { ...currentState.health, ok: true, counts } : undefined,
      message: "Saved to local MySQL database"
    });
    return { ok: true, syncedAt, counts };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "MySQL backend offline";
    emitState({ status: "offline", message: msg });
    return { ok: false, error: msg };
  }
}

export async function pullBundleFromMysql(): Promise<{
  ok: boolean;
  importedRecords?: number;
  updatedAt?: string;
  error?: string;
}> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/sync/pull",
      { headers: { ...getAuthHeaders() } },
      5000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Unable to read from MySQL") };
    }
    const bundle = json.bundle as ExportBundle | null;
    if (!bundle) {
      return { ok: true, importedRecords: 0 };
    }
    suppressAutoPush = true;
    try {
      const { importedRecords } = await storageRepository.importBundle(bundle, "replace");
      const firstHh = bundle.data.households?.[0]?.id ?? null;
      if (firstHh && !useAppStore.getState().activeHouseholdId) {
        useAppStore.getState().setActiveHouseholdId(firstHh);
      }
      return {
        ok: true,
        importedRecords,
        updatedAt: json.updatedAt ? String(json.updatedAt) : undefined
      };
    } finally {
      suppressAutoPush = false;
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to reach MySQL server" };
  }
}

export async function hydrateFromMysqlIfLocalEmpty(): Promise<boolean> {
  const session = useAppStore.getState().authSession;
  if (!session || session.provider !== "mysql") {
    void checkMysqlHealth();
    return false;
  }
  const localCount = await db.households.count();
  if (localCount > 0) {
    void checkMysqlHealth();
    return false;
  }
  const health = await checkMysqlHealth();
  if (!health.ok) return false;
  const pulled = await pullBundleFromMysql();
  return Boolean(pulled.ok && (pulled.importedRecords ?? 0) > 0);
}

export function scheduleAutoMysqlSync(delayMs = 700): void {
  if (suppressAutoPush || backendReachable !== true) return;
  if (useAppStore.getState().authSession?.provider !== "mysql") return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    void pushBundleToMysql();
  }, delayMs);
}

export function installAutoMysqlPersistenceHooks(): void {
  if (hooksInstalled || typeof window === "undefined") return;
  hooksInstalled = true;

  const watchedTables = [
    db.userProfiles,
    db.userSettings,
    db.households,
    db.householdMembers,
    db.utilityProviders,
    db.utilityAccounts,
    db.rooms,
    db.meters,
    db.meterReadings,
    db.meterReplacements,
    db.bills,
    db.billAttachments,
    db.payments,
    db.appliances,
    db.waterActivities,
    db.tariffPlans,
    db.tariffVersions,
    db.budgets,
    db.consumptionEvents,
    db.leakTests
  ];

  for (const table of watchedTables) {
    table.hook("creating", () => {
      scheduleAutoMysqlSync();
    });
    table.hook("updating", () => {
      scheduleAutoMysqlSync();
    });
    table.hook("deleting", () => {
      scheduleAutoMysqlSync();
    });
  }
}

export async function saveInquiryToMysql(payload: {
  id: string;
  name: string;
  contact: string;
  propertyType: string;
  topic: string;
  message: string;
  createdAt: string;
}): Promise<boolean> {
  if (backendReachable === false) return false;
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/inquiries",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      },
      2500
    );
    return Boolean(ok && json.ok === true);
  } catch {
    return false;
  }
}

export async function loginMysqlAccount(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  error?: string;
  user?: { id: string; email: string; displayName: string };
}> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/auth/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      },
      4000
    );
    if (!ok || json.ok !== true || !json.token || !json.user) {
      return {
        ok: false,
        error: String(json.error ?? (json.offline ? "MySQL API server not running (start with npm run dev)." : "Invalid login credentials."))
      };
    }
    const u = json.user as { id: string; email: string; displayName: string };
    useAppStore.getState().setAuthSession({
      token: String(json.token),
      userId: u.id,
      email: u.email,
      displayName: u.displayName,
      provider: "mysql"
    });
    backendReachable = true;
    writeCachedOffline(false);
    return { ok: true, user: u };
  } catch {
    return { ok: false, error: "Could not reach MySQL backend server." };
  }
}

export async function registerMysqlAccount(
  displayName: string,
  email: string,
  password: string
): Promise<{
  ok: boolean;
  error?: string;
  user?: { id: string; email: string; displayName: string };
}> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/auth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, email, password })
      },
      4000
    );
    if (!ok || json.ok !== true || !json.token || !json.user) {
      return {
        ok: false,
        error: String(json.error ?? (json.offline ? "MySQL API server not running (start with npm run dev)." : "Registration failed."))
      };
    }
    const u = json.user as { id: string; email: string; displayName: string };
    useAppStore.getState().setAuthSession({
      token: String(json.token),
      userId: u.id,
      email: u.email,
      displayName: u.displayName,
      provider: "mysql"
    });
    backendReachable = true;
    writeCachedOffline(false);
    return { ok: true, user: u };
  } catch {
    return { ok: false, error: "Could not reach MySQL backend server." };
  }
}

export async function logoutMysqlAccount(): Promise<void> {
  try {
    await fetchJsonWithTimeout(
      "/api/auth/logout",
      { method: "POST", headers: { ...getAuthHeaders() } },
      2500
    );
  } catch {
    // Clear local session regardless
  }
  useAppStore.getState().clearAuthSession();
}
