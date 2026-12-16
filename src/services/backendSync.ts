import { db } from "@/database/db";
import { ensureSystemSeeded } from "@/database/seed";
import { storageRepository } from "@/repositories/storageAdapter";
import { useAppStore, type PlanTier, type UserPermissionOverrides } from "@/store/useAppStore";
import type { ExportBundle } from "@/types/models";

export interface BackendHealthInfo {
  ok: boolean;
  engine?: string;
  version?: string;
  database?: string;
  cloudinaryConfigured?: boolean;
  counts?: Record<string, number>;
  error?: string;
}

export interface SyncSnapshotState {
  status: "idle" | "syncing" | "synced" | "offline" | "error";
  lastSyncedAt?: string;
  health?: BackendHealthInfo;
  message?: string;
}

const OFFLINE_CACHE_KEY = "utilitysense_backend_offline";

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
let currentState: SyncSnapshotState = { status: "idle" };
const listeners = new Set<(state: SyncSnapshotState) => void>();

function emitState(patch: Partial<SyncSnapshotState>) {
  currentState = { ...currentState, ...patch };
  for (const fn of listeners) fn(currentState);
}

export function subscribeSyncState(listener: (state: SyncSnapshotState) => void): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => listeners.delete(listener);
}

async function fetchJsonWithTimeout(url: string, init?: RequestInit, timeoutMs = 4500) {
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
        // Ignore non-JSON error responses
      }
    }
    return { status: res.status, ok: res.ok, json };
  } finally {
    clearTimeout(timer);
  }
}

function getAuthHeaders(): Record<string, string> {
  const session = useAppStore.getState().authSession;
  if (session?.provider === "neon" && session.token) {
    return { Authorization: `Bearer ${session.token}` };
  }
  return {};
}

export async function checkBackendHealth(force = false): Promise<BackendHealthInfo> {
  if (!force && backendReachable === false) {
    return currentState.health ?? { ok: false, error: "Backend database unreachable" };
  }
  try {
    const { ok, json } = await fetchJsonWithTimeout("/api/health", undefined, 10000);
    if (!ok || json.ok !== true) {
      backendReachable = false;
      writeCachedOffline(true);
      const errMsg = String(json.error ?? "Neon database not configured or unreachable");
      emitState({
        status: "offline",
        health: {
          ok: false,
          engine: "neon",
          cloudinaryConfigured: Boolean(json.cloudinaryConfigured),
          error: errMsg
        }
      });
      return { ok: false, cloudinaryConfigured: Boolean(json.cloudinaryConfigured), error: errMsg };
    }
    backendReachable = true;
    writeCachedOffline(false);
    const health = json as unknown as BackendHealthInfo;
    emitState({ status: currentState.lastSyncedAt ? "synced" : "idle", health });
    return health;
  } catch {
    backendReachable = false;
    writeCachedOffline(true);
    emitState({ status: "offline", health: { ok: false, error: "Backend API unreachable" } });
    return { ok: false, error: "Backend API unreachable" };
  }
}

/** Trim huge local-only base64 images before sending JSON over Vercel serverless payloads. */
function compactBundleForCloudSync(bundle: ExportBundle): ExportBundle {
  const compactAttachments = (bundle.data.billAttachments ?? []).map((att) => {
    if (att.dataUrl.startsWith("data:") && att.dataUrl.length > 250_000) {
      return { ...att, dataUrl: "" };
    }
    return att;
  });
  return {
    ...bundle,
    data: {
      ...bundle.data,
      billAttachments: compactAttachments
    }
  };
}

export async function pushBundleToBackend(): Promise<{
  ok: boolean;
  syncedAt?: string;
  counts?: Record<string, number>;
  error?: string;
}> {
  try {
    emitState({ status: "syncing" });
    const rawBundle = await storageRepository.exportFullBundle();
    const bundle = compactBundleForCloudSync(rawBundle);
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/sync/push",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ bundle })
      },
      8000
    );

    if (!ok || json.ok !== true) {
      const errMsg = String(json.error ?? "Neon API unavailable");
      emitState({ status: "offline", message: errMsg });
      return { ok: false, error: errMsg };
    }

    const syncedAt = String(json.syncedAt ?? new Date().toISOString());
    const counts = (json.counts ?? {}) as Record<string, number>;
    emitState({
      status: "synced",
      lastSyncedAt: syncedAt,
      health: currentState.health ? { ...currentState.health, ok: true, counts } : undefined,
      message: "Saved to Neon PostgreSQL database"
    });
    return { ok: true, syncedAt, counts };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Backend offline";
    emitState({ status: "offline", message: msg });
    return { ok: false, error: msg };
  }
}

export async function pullBundleFromBackend(): Promise<{
  ok: boolean;
  importedRecords?: number;
  updatedAt?: string;
  error?: string;
}> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/sync/pull",
      { headers: { ...getAuthHeaders() } },
      10000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Unable to read from Neon database") };
    }
    const bundle = json.bundle as ExportBundle | null;
    if (!bundle) {
      return { ok: true, importedRecords: 0 };
    }
    suppressAutoPush = true;
    try {
      const { importedRecords } = await storageRepository.importBundle(bundle, "replace");
      await ensureSystemSeeded();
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
    return { ok: false, error: err instanceof Error ? err.message : "Failed to reach Neon backend" };
  }
}

export async function hydrateFromBackendIfLocalEmpty(): Promise<boolean> {
  const session = useAppStore.getState().authSession;
  if (!session || session.provider !== "neon") {
    void checkBackendHealth();
    return false;
  }
  const localCount = await db.households.count();
  if (localCount > 0) {
    void checkBackendHealth();
    return false;
  }
  const health = await checkBackendHealth();
  if (!health.ok) return false;
  const pulled = await pullBundleFromBackend();
  return Boolean(pulled.ok && (pulled.importedRecords ?? 0) > 0);
}

export function scheduleAutoSync(delayMs = 700): void {
  if (suppressAutoPush || backendReachable !== true) return;
  if (useAppStore.getState().authSession?.provider !== "neon") return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    void pushBundleToBackend();
  }, delayMs);
}

export function installAutoPersistenceHooks(): void {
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
    db.leakTests,
    db.applianceHistory,
    db.waterActivityHistory,
    db.simulationScenarios,
    db.applianceUsageLogs,
    db.applianceMeasurements,
    db.waterActivityLogs,
    db.waterFlowMeasurements,
    db.investigationReports
  ];

  for (const table of watchedTables) {
    table.hook("creating", () => {
      scheduleAutoSync();
    });
    table.hook("updating", () => {
      scheduleAutoSync();
    });
    table.hook("deleting", () => {
      scheduleAutoSync();
    });
  }
}

export async function saveInquiryToBackend(payload: {
  id: string;
  name: string;
  contact: string;
  propertyType: string;
  topic: string;
  message: string;
  createdAt: string;
}): Promise<{ ok: boolean; emailSent?: boolean }> {
  if (backendReachable === false) return { ok: false };
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/inquiries",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      },
      6000
    );
    return {
      ok: Boolean(ok && json.ok === true),
      emailSent: Boolean(json.emailSent)
    };
  } catch {
    return { ok: false };
  }
}

export interface AuthUserPayload {
  id: string;
  email: string;
  displayName: string;
  role?: "user" | "superadmin";
  planTier?: PlanTier;
  approvalStatus?: "pending" | "approved" | "suspended";
  emailVerified?: boolean;
  permissions?: UserPermissionOverrides;
}

export interface PackagePlanRecord {
  tier: string;
  name: string;
  tagline: string;
  monthlyPriceLkr: number;
  annualPriceLkr: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  maxRealHouseholds: number | null;
  maxSharedMembers: number;
  features: string[];
  highlighted: boolean;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface HouseholdShareRecord {
  id: string;
  ownerUserId: string;
  ownerEmail?: string | null;
  ownerName?: string | null;
  sharedWithEmail: string;
  householdName: string;
  accessLevel: "viewer" | "editor" | "manager";
  status: "active" | "pending" | "revoked";
  canEditBills: boolean;
  canManageAppliances: boolean;
  canExportReports: boolean;
  grantedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlanUpgradeRequestRecord {
  id: string;
  userId: string;
  userEmail?: string | null;
  userName?: string | null;
  currentTier?: PlanTier;
  requestedTier: string;
  billingCycle: "monthly" | "annual";
  paymentReference?: string | null;
  notes?: string | null;
  status: "pending" | "approved" | "rejected";
  adminNotes?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  displayName: string;
  role: "user" | "superadmin";
  planTier: PlanTier;
  approvalStatus: "pending" | "approved" | "suspended";
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  permissions?: UserPermissionOverrides;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
  activeSessionCount: number;
  lastSyncedAt?: string | null;
  pendingRequestCount: number;
}

export interface AdminInquiryRecord {
  id: string;
  name: string;
  contact?: string | null;
  propertyType: string;
  topic: string;
  message: string;
  status: "new" | "in_review" | "approved" | "resolved" | "rejected";
  adminNotes?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface AdminOverviewResponse {
  ok: boolean;
  error?: string;
  generatedAt?: string;
  metrics?: {
    totalUsers: number;
    activeSessions: number;
    newUsersLast7d: number;
    newUsersLast30d: number;
    superadminCount: number;
    freeUsers: number;
    proUsers: number;
    familyProUsers: number;
    paidCustomers: number;
    suspendedUsers: number;
    pendingAccounts: number;
    unverifiedUsers?: number;
    pendingUpgradeRequests: number;
    openInquiries: number;
    activeSharesCount?: number;
    estimatedMrrLkr: number;
    estimatedMrrUsd: number;
  };
  appTelemetry?: Record<string, number>;
  users?: AdminUserRecord[];
  upgradeRequests?: PlanUpgradeRequestRecord[];
  inquiries?: AdminInquiryRecord[];
  packages?: PackagePlanRecord[];
  shares?: HouseholdShareRecord[];
}

function applyUserPayloadToStore(token: string, u: AuthUserPayload) {
  const store = useAppStore.getState();
  const nextTier: PlanTier = String(u.planTier ?? "").trim().toLowerCase() || "free";
  const nextRole = u.role === "superadmin" ? "superadmin" : "user";
  store.setPlanTier(nextTier);
  store.setAuthSession({
    token,
    userId: u.id,
    email: u.email,
    displayName: u.displayName,
    provider: "neon",
    role: nextRole,
    planTier: nextTier,
    emailVerified: u.emailVerified,
    permissions: u.permissions ?? {}
  });
}

export async function loginAccount(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  error?: string;
  requiresVerification?: boolean;
  email?: string;
  user?: AuthUserPayload;
}> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/auth/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      },
      8000
    );
    if (!ok || json.ok !== true || !json.token || !json.user) {
      return {
        ok: false,
        requiresVerification: Boolean(json.requiresVerification),
        email: json.email ? String(json.email) : undefined,
        error: String(json.error ?? "Invalid login credentials.")
      };
    }
    const u = json.user as AuthUserPayload;
    applyUserPayloadToStore(String(json.token), u);
    backendReachable = true;
    writeCachedOffline(false);
    return { ok: true, user: u };
  } catch {
    return { ok: false, error: "Could not reach backend server." };
  }
}

export async function registerAccount(
  displayName: string,
  email: string,
  password: string
): Promise<{
  ok: boolean;
  requiresVerification?: boolean;
  email?: string;
  emailSent?: boolean;
  warning?: string;
  message?: string;
  error?: string;
  user?: AuthUserPayload;
}> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/auth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, email, password })
      },
      12000
    );
    if (!ok || json.ok !== true) {
      return {
        ok: false,
        requiresVerification: Boolean(json.requiresVerification),
        email: json.email ? String(json.email) : undefined,
        error: String(json.error ?? "Registration failed.")
      };
    }

    if (json.requiresVerification && !json.token) {
      backendReachable = true;
      writeCachedOffline(false);
      return {
        ok: true,
        requiresVerification: true,
        email: String(json.email ?? email),
        emailSent: Boolean(json.emailSent),
        warning: json.warning ? String(json.warning) : undefined,
        message: json.message ? String(json.message) : undefined
      };
    }

    if (!json.token || !json.user) {
      return {
        ok: false,
        error: String(json.error ?? "Registration did not issue a session.")
      };
    }

    const u = json.user as AuthUserPayload;
    applyUserPayloadToStore(String(json.token), u);
    backendReachable = true;
    writeCachedOffline(false);
    return { ok: true, requiresVerification: false, user: u };
  } catch {
    return { ok: false, error: "Could not reach backend server." };
  }
}

export async function verifyEmailAccount(payload: {
  email?: string;
  code?: string;
  token?: string;
}): Promise<{
  ok: boolean;
  expired?: boolean;
  error?: string;
  user?: AuthUserPayload;
}> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/auth/verify-email",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      },
      8000
    );
    if (!ok || json.ok !== true || !json.token || !json.user) {
      return {
        ok: false,
        expired: Boolean(json.expired),
        error: String(json.error ?? "Verification failed.")
      };
    }
    const u = json.user as AuthUserPayload;
    applyUserPayloadToStore(String(json.token), u);
    backendReachable = true;
    writeCachedOffline(false);
    return { ok: true, user: u };
  } catch {
    return { ok: false, error: "Could not reach backend server." };
  }
}

export async function resendVerificationEmail(email: string): Promise<{
  ok: boolean;
  alreadyVerified?: boolean;
  emailSent?: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/auth/resend-verification",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      },
      12000
    );
    if (!ok || json.ok !== true) {
      return {
        ok: false,
        error: String(json.error ?? "Unable to resend verification email.")
      };
    }
    return {
      ok: true,
      alreadyVerified: Boolean(json.alreadyVerified),
      emailSent: Boolean(json.emailSent),
      message: json.message ? String(json.message) : undefined
    };
  } catch {
    return { ok: false, error: "Could not reach backend server." };
  }
}

export async function refreshAuthSession(): Promise<AuthUserPayload | null> {
  const session = useAppStore.getState().authSession;
  if (!session?.token || session.provider !== "neon") return null;
  try {
    const { status, ok, json } = await fetchJsonWithTimeout(
      "/api/auth/me",
      { headers: { ...getAuthHeaders() } },
      6000
    );
    if (status === 401 || status === 403) {
      useAppStore.getState().clearAuthSession();
      return null;
    }
    if (!ok || json.ok !== true || !json.user) return null;
    const u = json.user as AuthUserPayload;
    applyUserPayloadToStore(session.token, u);
    return u;
  } catch {
    return null;
  }
}

export async function logoutAccount(): Promise<void> {
  try {
    await fetchJsonWithTimeout(
      "/api/auth/logout",
      { method: "POST", headers: { ...getAuthHeaders() } },
      3000
    );
  } catch {
    // Clear local session regardless
  }
  useAppStore.getState().setPlanTier("free");
  useAppStore.getState().clearAuthSession();
}

export async function fetchMyPlanRequests(): Promise<{
  ok: boolean;
  requests?: PlanUpgradeRequestRecord[];
  error?: string;
}> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/plans/request",
      { headers: { ...getAuthHeaders() } },
      6000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Unable to load requests") };
    }
    return { ok: true, requests: (json.requests as PlanUpgradeRequestRecord[]) ?? [] };
  } catch {
    return { ok: false, error: "Failed to reach server." };
  }
}

export async function fetchPublicPlanCatalog(): Promise<PackagePlanRecord[] | null> {
  try {
    const { ok, json } = await fetchJsonWithTimeout("/api/plans", undefined, 5000);
    if (!ok || json.ok !== true || !Array.isArray(json.plans)) return null;
    return json.plans as PackagePlanRecord[];
  } catch {
    return null;
  }
}

export async function submitPlanUpgradeRequest(payload: {
  requestedTier: string;
  billingCycle: "monthly" | "annual";
  paymentReference?: string;
  notes?: string;
}): Promise<{ ok: boolean; request?: PlanUpgradeRequestRecord; error?: string }> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/plans/request",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(payload)
      },
      7000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Failed to submit upgrade request.") };
    }
    return { ok: true, request: json.request as PlanUpgradeRequestRecord };
  } catch {
    return { ok: false, error: "Network error submitting upgrade request." };
  }
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/admin/overview",
      { headers: { ...getAuthHeaders() } },
      10000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Failed to load Superadmin overview.") };
    }
    return json as unknown as AdminOverviewResponse;
  } catch {
    return { ok: false, error: "Could not reach Superadmin API." };
  }
}

export async function adminUpdateUser(payload: {
  userId: string;
  role?: "user" | "superadmin";
  planTier?: PlanTier;
  approvalStatus?: "pending" | "approved" | "suspended";
  emailVerified?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/admin/users",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(payload)
      },
      7000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Failed to update user.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error updating user." };
  }
}

export async function adminReviewRequest(
  payload:
    | { kind: "upgrade"; requestId: string; decision: "approved" | "rejected"; adminNotes?: string }
    | {
        kind: "inquiry";
        inquiryId: string;
        status: "new" | "in_review" | "approved" | "resolved" | "rejected";
        adminNotes?: string;
      }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/admin/requests",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(payload)
      },
      7000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Action failed.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error updating request." };
  }
}

export async function adminSavePackage(payload: {
  tier: string;
  name: string;
  tagline: string;
  monthlyPriceLkr: number;
  annualPriceLkr: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  maxRealHouseholds: number | null;
  maxSharedMembers: number;
  features: string[];
  highlighted: boolean;
  isActive: boolean;
  sortOrder: number;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/admin/packages",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ action: "upsert", ...payload })
      },
      7000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Failed to save package.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error saving package." };
  }
}

export async function adminDeletePackage(tier: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/admin/packages",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ action: "delete", tier })
      },
      7000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Failed to delete package.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error deleting package." };
  }
}

export async function adminUpdateUserPermissions(
  userId: string,
  permissions: UserPermissionOverrides
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/admin/permissions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ kind: "user_permissions", userId, permissions })
      },
      7000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Failed to update permissions.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error saving permissions." };
  }
}

export async function adminManageShare(
  payload:
    | {
        kind: "create_share";
        ownerUserId: string;
        sharedWithEmail: string;
        householdName: string;
        accessLevel: "viewer" | "editor" | "manager";
        canEditBills: boolean;
        canManageAppliances: boolean;
        canExportReports: boolean;
      }
    | {
        kind: "update_share";
        shareId: string;
        status: "active" | "pending" | "revoked";
        accessLevel: "viewer" | "editor" | "manager";
        canEditBills: boolean;
        canManageAppliances: boolean;
        canExportReports: boolean;
      }
    | { kind: "delete_share"; shareId: string }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { ok, json } = await fetchJsonWithTimeout(
      "/api/admin/permissions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(payload)
      },
      7000
    );
    if (!ok || json.ok !== true) {
      return { ok: false, error: String(json.error ?? "Failed to update sharing access.") };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error updating sharing access." };
  }
}
