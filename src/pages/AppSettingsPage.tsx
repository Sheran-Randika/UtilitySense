import { Settings, PlayCircle, Sparkles, Crown, RotateCcw } from "lucide-react";
import { db } from "@/database/db";
import { seedDemoHousehold } from "@/database/seed";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { useEntitlements } from "@/services/entitlements";
import { useAppStore, type PersonalFocusMode } from "@/store/useAppStore";
import { PageHeader, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { CurrencyCode, LocaleCode, ThemeMode } from "@/types/models";
import { useNavigate } from "react-router-dom";
import { nowIso } from "@/utils/dates";

export function AppSettingsPage() {
  const navigate = useNavigate();
  const { userSettings, household } = useHouseholdData();
  const entitlements = useEntitlements();
  const {
    theme,
    setTheme,
    locale,
    setLocale,
    currency,
    setCurrency,
    setActiveHouseholdId,
    personalFocus,
    setPersonalFocus,
    dismissedInsightIds,
    resetDismissedInsights
  } = useAppStore();

  const updateSettings = async (patch: Record<string, unknown>) => {
    if (!userSettings) return;
    await db.userSettings.update(userSettings.id, {
      ...patch,
      updatedAt: nowIso()
    });
    notify("Preferences saved");
  };

  const handleLoadDemo = async () => {
    const id = await seedDemoHousehold();
    setActiveHouseholdId(id);
    notify("Demo Household loaded", "Switched to isolated Sri Lankan demo mode.");
    navigate("/");
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <PageHeader
        title="Application Settings"
        subtitle="Customize appearance, localization (English, Sinhala, Tamil infrastructure), currency, and Sri Lankan tax defaults."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-emerald-600" /> Display & Localization
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="set-theme">Theme Mode</Label>
            <SelectNative
              id="set-theme"
              value={theme}
              onChange={(e) => {
                const v = e.target.value as ThemeMode;
                setTheme(v);
                updateSettings({ theme: v });
              }}
            >
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
              <option value="system">System Preference</option>
            </SelectNative>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="set-lang">Language (Localization Ready)</Label>
            <SelectNative
              id="set-lang"
              value={locale}
              onChange={(e) => {
                const v = e.target.value as LocaleCode;
                setLocale(v);
                updateSettings({ language: v });
              }}
            >
              <option value="en">English (Default)</option>
              <option value="si">සිංහල (Sinhala)</option>
              <option value="ta">தமிழ் (Tamil)</option>
            </SelectNative>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="set-curr">Preferred Currency</Label>
            <SelectNative
              id="set-curr"
              value={household?.currency ?? currency}
              onChange={async (e) => {
                const v = e.target.value as CurrencyCode;
                setCurrency(v);
                await updateSettings({ currency: v });
                if (household) {
                  await db.households.update(household.id, { currency: v, updatedAt: nowIso() });
                }
              }}
            >
              <option value="LKR">LKR (Rs.)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="INR">INR (₹)</option>
            </SelectNative>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="set-tz">Timezone</Label>
            <Input id="set-tz" value={userSettings?.timezone ?? "Asia/Colombo"} readOnly />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tax & Levy Calculation Defaults</CardTitle>
          <CardDescription>
            Control whether statutory taxes (SSCL 2.5% on electricity, VAT 18% on water) are automatically included in estimates.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border p-3">
            <div>
              <p className="text-sm font-medium">Include 2.5% SSCL on Electricity Estimates</p>
              <p className="text-xs text-muted-foreground">
                Disable to compare directly against PUCSL pre-tax web calculator totals
              </p>
            </div>
            <Switch
              checked={userSettings?.includeElectricitySsclByDefault ?? true}
              onCheckedChange={(v) => updateSettings({ includeElectricitySsclByDefault: v })}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border p-3">
            <div>
              <p className="text-sm font-medium">Include 18% VAT on NWSDB Water Estimates</p>
              <p className="text-xs text-muted-foreground">
                Water supply is SSCL-exempt; standard NWSDB domestic bills carry 18% VAT
              </p>
            </div>
            <Switch
              checked={userSettings?.includeWaterVatByDefault ?? true}
              onCheckedChange={(v) => updateSettings({ includeWaterVatByDefault: v })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-600" /> Anonymous Device Personalization (No Login Needed)
          </CardTitle>
          <CardDescription>
            Tailors insights and recommendation priority cleanly to your local browser workspace without email or passwords.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="set-focus">Personal Utility Focus</Label>
              <SelectNative
                id="set-focus"
                value={personalFocus}
                onChange={(e) => {
                  setPersonalFocus(e.target.value as PersonalFocusMode);
                  notify("Focus preference updated");
                }}
              >
                <option value="balanced">Balanced Overview</option>
                <option value="cost">Minimize Monthly Cost &amp; Cliff Alerts</option>
                <option value="efficiency">Electricity &amp; Appliance Efficiency</option>
                <option value="water_safety">Water Conservation &amp; Leak Safety</option>
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-dev-id">Local Anonymous Device ID</Label>
              <Input id="set-dev-id" value={entitlements.deviceId} readOnly className="font-mono text-xs" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={dismissedInsightIds.length === 0}
              onClick={() => {
                resetDismissedInsights();
                notify("Insights restored", "All previously dismissed recommendations are visible again.");
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restore Dismissed Insights ({dismissedInsightIds.length})
            </Button>

            <Button type="button" size="sm" variant="outline" onClick={() => navigate("/pricing")}>
              <Crown className="h-3.5 w-3.5 text-amber-500" />
              Active Plan: {entitlements.definition.name}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Demonstration Dataset</CardTitle>
          <CardDescription>
            Load an isolated sample Sri Lankan household without altering your real household records.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={handleLoadDemo}>
            <PlayCircle className="h-4 w-4" /> Load Isolated Demo Household
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
