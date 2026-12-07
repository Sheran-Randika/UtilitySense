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

export type PlanTier = string;
export type PersonalFocusMode = "balanced" | "cost" | "efficiency" | "water_safety";

export interface UserPermissionOverrides {
  unlimitedHouseholds?: boolean;
  cloudSync?: boolean;
  sharedMembers?: boolean;
  landlordSplitReports?: boolean;
  multiYearAnalytics?: boolean;
}

export interface AuthSession {
  token: string;
  userId: string;
  email: string;
  displayName: string;
  provider: "neon";
  role?: "user" | "superadmin";
  planTier?: PlanTier;
  emailVerified?: boolean;
  permissions?: UserPermissionOverrides;
}

interface AppState {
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
  planTier: PlanTier;
  authSession: AuthSession | null;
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
  setPlanTier: (tier: PlanTier) => void;
  setAuthSession: (session: AuthSession | null) => void;
  clearAuthSession: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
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
      planTier: "free",
      authSession: null,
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
      setPlanTier: (planTier) => set({ planTier }),
      setAuthSession: (authSession) => set({ authSession }),
      clearAuthSession: () => set({ authSession: null })
    }),
    {
      name: "utilitysense-ui-store",
      partialize: (state) => ({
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
        planTier: state.planTier,
        authSession: state.authSession
      })
    }
  )
);
