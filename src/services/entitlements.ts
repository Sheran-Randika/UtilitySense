import { useAppStore, type PlanTier, type UserPermissionOverrides } from "@/store/useAppStore";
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
    name: "Free",
    tagline: "Complete utility tracking and bill intelligence in your secure cloud workspace.",
    monthlyPriceLkr: 0,
    annualPriceLkr: 0,
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    maxRealHouseholds: 2,
    maxSharedMembers: 1,
    features: [
      "Up to 2 households",
      "Full PUCSL & NWSDB tariff engines + What-If Simulator",
      "On-device bill scanning & e-bill SMS text extraction",
      "28 appliance presets & 16 water activity presets",
      "Secure cloud account backup, bill photo storage & JSON/CSV/PDF exports"
    ]
  },
  {
    tier: "pro",
    name: "UtilitySense Pro",
    tagline: "Multi-property portfolio scale, deeper analytics & priority tariff updates.",
    monthlyPriceLkr: 690,
    annualPriceLkr: 5900,
    monthlyPriceUsd: 2.5,
    annualPriceUsd: 22,
    maxRealHouseholds: Number.POSITIVE_INFINITY,
    maxSharedMembers: 2,
    highlighted: true,
    features: [
      "Unlimited households, annexes & secondary properties",
      "Multi-device account synchronization & recovery",
      "Multi-year YoY comparison & sub-meter split worksheets",
      "Priority tariff schedule updates (export automations coming soon)"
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
      "Shared access for up to 10 family members or collaborators (coming soon)",
      "Tenant bill-split summaries & property-wide CSV pack (coming soon)",
      "Dedicated custom regional tariff onboarding support"
    ]
  }
];

export function getPlanDefinition(tier: PlanTier, catalog: PlanDefinition[] = PLAN_CATALOG): PlanDefinition {
  const found = catalog.find((p) => p.tier === tier);
  if (found) return found;
  return {
    tier,
    name: tier.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    tagline: "Custom UtilitySense plan configured by platform administrator.",
    monthlyPriceLkr: 0,
    annualPriceLkr: 0,
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    maxRealHouseholds: tier === "free" ? 2 : Number.POSITIVE_INFINITY,
    maxSharedMembers: tier === "family_pro" ? 10 : 2,
    features: []
  };
}

export function getEntitlementLimits(
  tier: PlanTier,
  overrides?: UserPermissionOverrides,
  catalog: PlanDefinition[] = PLAN_CATALOG
) {
  const def = getPlanDefinition(tier, catalog);
  const maxHomes =
    overrides?.unlimitedHouseholds === true
      ? Number.POSITIVE_INFINITY
      : overrides?.unlimitedHouseholds === false
        ? 2
        : def.maxRealHouseholds;
  return {
    tier,
    maxRealHouseholds: maxHomes,
    maxSharedMembers: def.maxSharedMembers,
    canUseCloudSync: overrides?.cloudSync ?? tier !== "free",
    canShareHousehold:
      overrides?.sharedMembers ?? (tier === "family_pro" || def.maxSharedMembers >= 5),
    canUseUnlimitedHouseholds:
      overrides?.unlimitedHouseholds ?? (!Number.isFinite(maxHomes) || maxHomes > 2)
  };
}

export function hasProFeatureAccess(
  tier: PlanTier,
  feature: ProFeatureKey,
  overrides?: UserPermissionOverrides
): boolean {
  if (feature === "unlimited_households" && overrides?.unlimitedHouseholds !== undefined) {
    return overrides.unlimitedHouseholds;
  }
  if (feature === "cloud_sync" && overrides?.cloudSync !== undefined) {
    return overrides.cloudSync;
  }
  if (feature === "shared_members" && overrides?.sharedMembers !== undefined) {
    return overrides.sharedMembers;
  }
  if (feature === "landlord_split_reports" && overrides?.landlordSplitReports !== undefined) {
    return overrides.landlordSplitReports;
  }
  if (feature === "multi_year_analytics" && overrides?.multiYearAnalytics !== undefined) {
    return overrides.multiYearAnalytics;
  }
  if (tier === "family_pro") return true;
  if (tier === "pro") {
    return feature !== "shared_members";
  }
  return tier !== "free";
}

export function canAddRealHousehold(
  households: Household[],
  tier: PlanTier,
  overrides?: UserPermissionOverrides
): {
  allowed: boolean;
  realCount: number;
  limit: number;
} {
  const realCount = households.length;
  const limit = getEntitlementLimits(tier, overrides).maxRealHouseholds;
  return {
    allowed: realCount < limit,
    realCount,
    limit
  };
}

export function useEntitlements() {
  const { planTier, authSession } = useAppStore();
  const overrides = authSession?.permissions;

  return {
    tier: planTier,
    accountEmail: authSession?.email ?? null,
    definition: getPlanDefinition(planTier),
    limits: getEntitlementLimits(planTier, overrides),
    hasFeature: (feature: ProFeatureKey) => hasProFeatureAccess(planTier, feature, overrides)
  };
}
