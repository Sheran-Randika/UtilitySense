import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { storageRepository } from "@/repositories/storageAdapter";
import type { PlanTier } from "@/store/useAppStore";
import type { ExportBundle } from "@/types/models";

export interface SyncStatusResult {
  configured: boolean;
  status: "disabled" | "synced" | "conflict" | "error";
  message: string;
  syncedAt?: string;
  conflictsCount?: number;
}

export interface CloudSessionInfo {
  configured: boolean;
  signedIn: boolean;
  userId: string | null;
  email: string | null;
}

export interface CloudSubscriptionInfo {
  tier: PlanTier;
  status: string;
  provider?: string;
  currentPeriodEnd?: string | null;
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    });
  }
  return cachedClient;
}

export async function getCloudSessionInfo(): Promise<CloudSessionInfo> {
  const client = getSupabaseClient();
  if (!client) {
    return { configured: false, signedIn: false, userId: null, email: null };
  }
  const { data } = await client.auth.getSession();
  const user = data.session?.user;
  return {
    configured: true,
    signedIn: Boolean(user),
    userId: user?.id ?? null,
    email: user?.email ?? null
  };
}

export async function signInCloudWithPassword(
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string; userId?: string; email?: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error: error.message };
  return { ok: true, userId: data.user?.id, email: data.user?.email ?? email };
}

export async function signUpCloudWithPassword(
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string; message?: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.auth.signUp({ email, password });
  if (error) return { ok: false, error: error.message };
  return { ok: true, message: "Account created. Verify via confirmation email if prompted by your Supabase project." };
}

export async function signInCloudWithMagicLink(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/settings/backup` : undefined
    }
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function signOutFromCloud(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function fetchCloudSubscription(userId: string): Promise<CloudSubscriptionInfo> {
  const client = getSupabaseClient();
  if (!client) return { tier: "free", status: "offline" };

  const { data, error } = await client
    .from("subscriptions")
    .select("plan_tier, status, billing_provider, current_period_end")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    return { tier: "free", status: "active" };
  }

  const active = data.status === "active" || data.status === "trialing";
  const tier: PlanTier =
    active && (data.plan_tier === "pro" || data.plan_tier === "family_pro")
      ? data.plan_tier
      : "free";

  return {
    tier,
    status: String(data.status ?? "active"),
    provider: data.billing_provider ? String(data.billing_provider) : undefined,
    currentPeriodEnd: data.current_period_end ? String(data.current_period_end) : null
  };
}

/**
 * Non-destructive cloud sync check:
 * Never silently overwrites local unsynchronized changes.
 * Compares snapshot timestamps and requires explicit user conflict resolution when remote is newer.
 */
export async function syncHouseholdSnapshotToCloud(householdId: string): Promise<SyncStatusResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      configured: false,
      status: "disabled",
      message: "Optional Supabase sync is not configured (.env variables absent). Local IndexedDB remains active."
    };
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData.session) {
      return {
        configured: true,
        status: "error",
        message: "Sign in to your Supabase account above to synchronize across devices."
      };
    }

    const bundle = await storageRepository.exportFullBundle();
    const householdPayload = {
      household_id: householdId,
      user_id: sessionData.session.user.id,
      payload: bundle,
      updated_at: new Date().toISOString()
    };

    const { data: existing, error: fetchErr } = await client
      .from("household_backups")
      .select("updated_at")
      .eq("household_id", householdId)
      .maybeSingle();

    if (fetchErr) {
      return {
        configured: true,
        status: "error",
        message: fetchErr.message
      };
    }

    if (existing?.updated_at && bundle.exportedAt && existing.updated_at > bundle.exportedAt) {
      return {
        configured: true,
        status: "conflict",
        conflictsCount: 1,
        message: "Newer cloud snapshot detected. Pull from cloud or resolve conflict before overwriting."
      };
    }

    const { error: upsertErr } = await client.from("household_backups").upsert(householdPayload);
    if (upsertErr) {
      return {
        configured: true,
        status: "error",
        message: upsertErr.message
      };
    }

    return {
      configured: true,
      status: "synced",
      message: "Synchronized local snapshot safely to Supabase.",
      syncedAt: householdPayload.updated_at
    };
  } catch (err) {
    return {
      configured: true,
      status: "error",
      message: err instanceof Error ? err.message : "Cloud sync failed."
    };
  }
}

export async function pullHouseholdSnapshotFromCloud(householdId: string): Promise<{
  ok: boolean;
  importedRecords?: number;
  updatedAt?: string;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data: sessionData } = await client.auth.getSession();
  if (!sessionData.session) return { ok: false, error: "Please sign in first." };

  const { data, error } = await client
    .from("household_backups")
    .select("payload, updated_at")
    .eq("household_id", householdId)
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  if (!data?.payload) return { ok: false, error: "No cloud snapshot found for this household." };

  const bundle = data.payload as ExportBundle;
  if (!bundle?.data || typeof bundle.schemaVersion !== "number") {
    return { ok: false, error: "Cloud snapshot payload format is invalid." };
  }

  const { importedRecords } = await storageRepository.importBundle(bundle, "replace");
  return {
    ok: true,
    importedRecords,
    updatedAt: data.updated_at ? String(data.updated_at) : undefined
  };
}
