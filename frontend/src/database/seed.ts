import { db } from "@/database/db";
import {
  DEFAULT_TARIFF_PLANS,
  DEFAULT_TARIFF_VERSIONS,
  DEFAULT_UTILITY_PROVIDERS
} from "@/config/tariffs";
import { UserProfile, UserSettings } from "@/types/models";
import { nowIso } from "@/utils/dates";

export async function ensureSystemSeeded(): Promise<void> {
  const [providerCount, planCount, versionCount, settingsCount] = await Promise.all([
    db.utilityProviders.count(),
    db.tariffPlans.count(),
    db.tariffVersions.count(),
    db.userSettings.count()
  ]);

  if (providerCount === 0) {
    await db.utilityProviders.bulkPut(DEFAULT_UTILITY_PROVIDERS);
  }
  if (planCount === 0) {
    await db.tariffPlans.bulkPut(DEFAULT_TARIFF_PLANS);
  }
  if (versionCount === 0) {
    await db.tariffVersions.bulkPut(DEFAULT_TARIFF_VERSIONS);
  }
  if (settingsCount === 0) {
    const ts = nowIso();
    const defaultSettings: UserSettings = {
      id: "settings_default",
      theme: "light",
      currency: "LKR",
      currencySymbol: "Rs.",
      language: "en",
      timezone: "Asia/Colombo",
      enableBrowserNotifications: false,
      includeElectricitySsclByDefault: true,
      includeWaterVatByDefault: true,
      defaultSeweragePercent: 0,
      createdAt: ts,
      updatedAt: ts
    };
    await db.userSettings.put(defaultSettings);
  }
}

export async function ensureUserProfile(onboardingCompleted = false): Promise<UserProfile> {
  const existing = await db.userProfiles.get("profile_default");
  if (existing) return existing;
  const ts = nowIso();
  const profile: UserProfile = {
    id: "profile_default",
    displayName: "Household Manager",
    preferredCurrency: "LKR",
    preferredLanguage: "en",
    timezone: "Asia/Colombo",
    onboardingCompleted,
    createdAt: ts,
    updatedAt: ts
  };
  await db.userProfiles.put(profile);
  return profile;
}
