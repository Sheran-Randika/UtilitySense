import { useAppStore, type PlanTier } from "@/store/useAppStore";
import type { Household } from "@/types/models";

export type ProFeatureKey =
  | "unlimited_households"
  | "cloud_sync"
  | "shared_members"
  | "landlord_split_reports"
  | "multi_year_analytics";

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  tagline: string;
  monthlyPriceLkr: number;
  annualPriceLkr: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  maxRealHouseholds: number;
  maxSharedMembers: number;
  features: string[];
  highlighted?: boolean;
}

export const PLAN_CATALOG: PlanDefinition[] = [
  {
    tier: "free",
    name: "Free Local",
    tagline: "Offline-first utility tracking with zero account required.",
    monthlyPriceLkr: 0,
    annualPriceLkr: 0,
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    maxRealHouseholds: 2,
    maxSharedMembers: 1,
    features: [
      "Up to 2 real households (+ isolated Demo Mode)",
      "Full PUCSL & NWSDB tariff engines + What-If Simulator",
      "On-device Tesseract OCR & E-Bill SMS text extraction",
      "26 electrical appliances & 16 water activity models",
      "IndexedDB offline storage + manual JSON/CSV/PDF backup"
    ]
  },
  {
    tier: "pro",
    name: "UtilitySense Pro",
    tagline: "Multi-device cloud sync, unlimited homes & deeper savings intelligence.",
    monthlyPriceLkr: 690,
    annualPriceLkr: 5900,
    monthlyPriceUsd: 2.5,
    annualPriceUsd: 22,
    maxRealHouseholds: Number.POSITIVE_INFINITY,
    maxSharedMembers: 2,
    highlighted: true,
    features: [
      "Unlimited households, annexes & secondary properties",
      "Automatic Supabase multi-device backup & restore (RLS protected)",
      "Server-verified Pro entitlement with offline grace cache",
      "Multi-year YoY comparison & sub-meter split worksheets",
      "Priority tariff schedule updates & export automations"
    ]
  },
  {
    tier: "family_pro",
    name: "Family & Property Pro",
    tagline: "Built for shared households, landlords & multi-unit managers.",
    monthlyPriceLkr: 1490,
    annualPriceLkr: 12900,
    monthlyPriceUsd: 5.0,
    annualPriceUsd: 45,
    maxRealHouseholds: Number.POSITIVE_INFINITY,
    maxSharedMembers: 10,
    features: [
      "Everything in UtilitySense Pro",
      "Up to 10 shared family or tenant cloud collaborators",
      "Role-aware Supabase household sharing (household_members_access)",
      "Tenant bill-split summaries & property-wide utility CSV pack",
      "Dedicated custom regional tariff onboarding support"
    ]
  }
];

export function getPlanDefinition(tier: PlanTier): PlanDefinition {
  return PLAN_CATALOG.find((p) => p.tier === tier) ?? PLAN_CATALOG[0];
}

export function getEntitlementLimits(tier: PlanTier) {
  const def = getPlanDefinition(tier);
  return {
    tier,
    maxRealHouseholds: def.maxRealHouseholds,
    maxSharedMembers: def.maxSharedMembers,
    canUseCloudSync: tier === "pro" || tier === "family_pro",
    canShareHousehold: tier === "family_pro",
    canUseUnlimitedHouseholds: tier === "pro" || tier === "family_pro"
  };
}

export function hasProFeatureAccess(tier: PlanTier, feature: ProFeatureKey): boolean {
  if (tier === "family_pro") return true;
  if (tier === "pro") {
    return feature !== "shared_members";
  }
  return false;
}

export function canAddRealHousehold(households: Household[], tier: PlanTier): {
  allowed: boolean;
  realCount: number;
  limit: number;
} {
  const realCount = households.filter((h) => !h.isDemo).length;
  const limit = getEntitlementLimits(tier).maxRealHouseholds;
  return {
    allowed: realCount < limit,
    realCount,
    limit
  };
}

export function useEntitlements() {
  const { cloudVerifiedTier, cloudVerifiedEmail, previewPlanTier, deviceId } = useAppStore();

  const effectiveTier: PlanTier = cloudVerifiedTier ?? previewPlanTier;
  const source: "cloud_verified" | "preview_mode" | "free_default" = cloudVerifiedTier
    ? "cloud_verified"
    : previewPlanTier !== "free"
      ? "preview_mode"
      : "free_default";

  return {
    tier: effectiveTier,
    source,
    cloudEmail: cloudVerifiedEmail,
    deviceId,
    definition: getPlanDefinition(effectiveTier),
    limits: getEntitlementLimits(effectiveTier),
    hasFeature: (feature: ProFeatureKey) => hasProFeatureAccess(effectiveTier, feature)
  };
}
