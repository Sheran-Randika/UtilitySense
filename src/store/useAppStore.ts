import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CurrencyCode, LocaleCode, ThemeMode } from "@/types/models";

export type DateRangePreset =
  | "current_period"
  | "last_month"
  | "last_3_months"
  | "last_6_months"
  | "last_12_months"
  | "custom";

export type PlanTier = "free" | "pro" | "family_pro";
export type PersonalFocusMode = "balanced" | "cost" | "efficiency" | "water_safety";

function createAnonymousDeviceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `dev_${crypto.randomUUID()}`;
  }
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

interface AppState {
  deviceId: string;
  activeHouseholdId: string | null;
  theme: ThemeMode;
  locale: LocaleCode;
  currency: CurrencyCode;
  sidebarCollapsed: boolean;
  quickAddOpen: boolean;
  isOffline: boolean;
  dateRangePreset: DateRangePreset;
  customStartDate: string;
  customEndDate: string;
  personalFocus: PersonalFocusMode;
  dismissedInsightIds: string[];
  previewPlanTier: PlanTier;
  cloudVerifiedTier: PlanTier | null;
  cloudVerifiedEmail: string | null;
  setActiveHouseholdId: (id: string | null) => void;
  setTheme: (theme: ThemeMode) => void;
  setLocale: (locale: LocaleCode) => void;
  setCurrency: (currency: CurrencyCode) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setQuickAddOpen: (open: boolean) => void;
  setIsOffline: (offline: boolean) => void;
  setDateRangePreset: (preset: DateRangePreset) => void;
  setCustomDateRange: (start: string, end: string) => void;
  setPersonalFocus: (focus: PersonalFocusMode) => void;
  dismissInsight: (insightId: string) => void;
  resetDismissedInsights: () => void;
  setPreviewPlanTier: (tier: PlanTier) => void;
  setCloudVerifiedEntitlement: (tier: PlanTier | null, email: string | null) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      deviceId: createAnonymousDeviceId(),
      activeHouseholdId: null,
      theme: "light",
      locale: "en",
      currency: "LKR",
      sidebarCollapsed: false,
      quickAddOpen: false,
      isOffline: typeof navigator !== "undefined" ? !navigator.onLine : false,
      dateRangePreset: "last_6_months",
      customStartDate: "",
      customEndDate: "",
      personalFocus: "balanced",
      dismissedInsightIds: [],
      previewPlanTier: "free",
      cloudVerifiedTier: null,
      cloudVerifiedEmail: null,
      setActiveHouseholdId: (id) => set({ activeHouseholdId: id }),
      setTheme: (theme) => set({ theme }),
      setLocale: (locale) => set({ locale }),
      setCurrency: (currency) => set({ currency }),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setQuickAddOpen: (open) => set({ quickAddOpen: open }),
      setIsOffline: (offline) => set({ isOffline: offline }),
      setDateRangePreset: (preset) => set({ dateRangePreset: preset }),
      setCustomDateRange: (start, end) => set({ customStartDate: start, customEndDate: end }),
      setPersonalFocus: (personalFocus) => set({ personalFocus }),
      dismissInsight: (insightId) =>
        set((s) => ({
          dismissedInsightIds: s.dismissedInsightIds.includes(insightId)
            ? s.dismissedInsightIds
            : [...s.dismissedInsightIds, insightId]
        })),
      resetDismissedInsights: () => set({ dismissedInsightIds: [] }),
      setPreviewPlanTier: (previewPlanTier) => set({ previewPlanTier }),
      setCloudVerifiedEntitlement: (cloudVerifiedTier, cloudVerifiedEmail) =>
        set({ cloudVerifiedTier, cloudVerifiedEmail })
    }),
    {
      name: "utilitysense-ui-store",
      partialize: (state) => ({
        deviceId: state.deviceId,
        activeHouseholdId: state.activeHouseholdId,
        theme: state.theme,
        locale: state.locale,
        currency: state.currency,
        sidebarCollapsed: state.sidebarCollapsed,
        dateRangePreset: state.dateRangePreset,
        customStartDate: state.customStartDate,
        customEndDate: state.customEndDate,
        personalFocus: state.personalFocus,
        dismissedInsightIds: state.dismissedInsightIds,
        previewPlanTier: state.previewPlanTier
      })
    }
  )
);
