import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sparkles, Zap, Droplets, Home, ArrowRight, ArrowLeft, PlayCircle } from "lucide-react";
import { db } from "@/database/db";
import { ensureSystemSeeded, ensureUserProfile, seedDemoHousehold } from "@/database/seed";
import { useAppStore } from "@/store/useAppStore";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative } from "@/components/ui/input";
import { notify } from "@/components/shared/CommonUI";
import { CurrencyCode, HouseType, LocaleCode } from "@/types/models";
import { nowIso, todayIso } from "@/utils/dates";
import { generateId } from "@/utils/formatters";

export function OnboardingPage() {
  const navigate = useNavigate();
  const { setActiveHouseholdId, setCurrency, setLocale } = useAppStore();
  const [step, setStep] = React.useState(1);
  const [submitting, setSubmitting] = React.useState(false);

  // Form state covering all Section 5 onboarding fields
  const [householdName, setHouseholdName] = React.useState("My Home");
  const [occupantsCount, setOccupantsCount] = React.useState("4");
  const [houseType, setHouseType] = React.useState<HouseType>("house");
  const [roomCount, setRoomCount] = React.useState("5");
  const [currency, setLocalCurrency] = React.useState<CurrencyCode>("LKR");
  const [language, setLocalLanguage] = React.useState<LocaleCode>("en");

  const [elecProviderId, setElecProviderId] = React.useState("prov_ceb");
  const [customElecProviderName, setCustomElecProviderName] = React.useState("");
  const [elecAccountNumber, setElecAccountNumber] = React.useState("");
  const [waterProviderId, setWaterProviderId] = React.useState("prov_nwsdb");
  const [customWaterProviderName, setCustomWaterProviderName] = React.useState("");
  const [waterAccountNumber, setWaterAccountNumber] = React.useState("");
  const [billingCycleStartDay, setBillingCycleStartDay] = React.useState("1");

  const [elecBudget, setElecBudget] = React.useState("");
  const [waterBudget, setWaterBudget] = React.useState("");
  const [lastElecReading, setLastElecReading] = React.useState("");
  const [lastWaterReading, setLastWaterReading] = React.useState("");

  const handleLoadDemo = async () => {
    setSubmitting(true);
    try {
      const demoId = await seedDemoHousehold();
      setActiveHouseholdId(demoId);
      notify("Demo Mode Activated", "Sample Sri Lankan household loaded in isolated demo mode.");
      navigate("/");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteOnboarding = async (skipOptionals = false) => {
    if (!householdName.trim()) {
      notify("Household name required", "Please enter a name for your household.", "error");
      setStep(1);
      return;
    }

    setSubmitting(true);
    try {
      await ensureSystemSeeded();
      const ts = nowIso();
      const hhId = generateId("hh");
      const occ = Math.max(1, Number(occupantsCount) || 1);
      const rmCnt = Math.max(1, Number(roomCount) || 1);
      const startDay = Math.max(1, Math.min(28, Number(billingCycleStartDay) || 1));

      let resolvedElecProviderId = elecProviderId;
      let resolvedElecName =
        elecProviderId === "prov_leco"
          ? "Lanka Electricity Company (LECO)"
          : "Ceylon Electricity Board (CEB / EDL)";
      let elecPlanId = elecProviderId === "prov_leco" ? "plan_leco_domestic" : "plan_ceb_domestic";

      if (elecProviderId === "custom" && customElecProviderName.trim()) {
        resolvedElecProviderId = generateId("prov");
        resolvedElecName = customElecProviderName.trim();
        await db.utilityProviders.put({
          id: resolvedElecProviderId,
          code: resolvedElecName.slice(0, 6).toUpperCase(),
          name: resolvedElecName,
          shortName: resolvedElecName.slice(0, 12),
          utilityType: "electricity",
          countryCode: "LK",
          isCustom: true,
          createdAt: ts,
          updatedAt: ts
        });
      }

      let resolvedWaterProviderId = waterProviderId;
      let resolvedWaterName = "National Water Supply & Drainage Board (NWSDB)";
      if (waterProviderId === "custom" && customWaterProviderName.trim()) {
        resolvedWaterProviderId = generateId("prov");
        resolvedWaterName = customWaterProviderName.trim();
        await db.utilityProviders.put({
          id: resolvedWaterProviderId,
          code: resolvedWaterName.slice(0, 6).toUpperCase(),
          name: resolvedWaterName,
          shortName: resolvedWaterName.slice(0, 12),
          utilityType: "water",
          countryCode: "LK",
          isCustom: true,
          createdAt: ts,
          updatedAt: ts
        });
      }

      const currSymbol =
        currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : currency === "INR" ? "₹" : "Rs.";

      await db.households.put({
        id: hhId,
        name: householdName.trim(),
        countryCode: "LK",
        currency,
        currencySymbol: currSymbol,
        timezone: "Asia/Colombo",
        houseType,
        roomCount: rmCnt,
        occupantsCount: occ,
        billingCycleStartDay: startDay,
        defaultElectricityProviderId: resolvedElecProviderId,
        defaultWaterProviderId: resolvedWaterProviderId,
        createdAt: ts,
        updatedAt: ts
      });

      // Default starter rooms
      const starterRooms = [
        { name: "Living Room", category: "living_room" as const },
        { name: "Master Bedroom", category: "bedroom" as const },
        { name: "Kitchen", category: "kitchen" as const },
        { name: "Main Bathroom", category: "bathroom" as const }
      ];
      await db.rooms.bulkPut(
        starterRooms.map((rm) => ({
          id: generateId("rm"),
          householdId: hhId,
          name: rm.name,
          category: rm.category,
          createdAt: ts,
          updatedAt: ts
        }))
      );

      // Starter household members
      await db.householdMembers.bulkPut(
        Array.from({ length: occ }, (_, i) => ({
          id: generateId("mem"),
          householdId: hhId,
          name: i === 0 ? "Primary Member" : `Member ${i + 1}`,
          role: i === 0 ? ("admin" as const) : ("adult" as const),
          active: true,
          createdAt: ts,
          updatedAt: ts
        }))
      );

      const elecAccId = generateId("acc");
      const waterAccId = generateId("acc");
      await db.utilityAccounts.bulkPut([
        {
          id: elecAccId,
          householdId: hhId,
          utilityType: "electricity",
          providerId: resolvedElecProviderId,
          providerName: resolvedElecName,
          accountNumber: skipOptionals ? undefined : elecAccountNumber.trim() || undefined,
          accountLabel: `${resolvedElecName} Account`,
          tariffCategory: "Domestic",
          tariffPlanId: elecPlanId,
          billingCycleStartDay: startDay,
          isActive: true,
          createdAt: ts,
          updatedAt: ts
        },
        {
          id: waterAccId,
          householdId: hhId,
          utilityType: "water",
          providerId: resolvedWaterProviderId,
          providerName: resolvedWaterName,
          accountNumber: skipOptionals ? undefined : waterAccountNumber.trim() || undefined,
          accountLabel: `${resolvedWaterName} Account`,
          tariffCategory: "Domestic",
          tariffPlanId: "plan_nwsdb_domestic",
          billingCycleStartDay: startDay,
          isActive: true,
          createdAt: ts,
          updatedAt: ts
        }
      ]);

      const eInit = !skipOptionals && lastElecReading ? Math.max(0, Number(lastElecReading)) : 0;
      const wInit = !skipOptionals && lastWaterReading ? Math.max(0, Number(lastWaterReading)) : 0;
      const elecMeterId = generateId("mtr");
      const waterMeterId = generateId("mtr");
      const today = todayIso();

      await db.meters.bulkPut([
        {
          id: elecMeterId,
          householdId: hhId,
          utilityAccountId: elecAccId,
          utilityType: "electricity",
          meterNumber: "EL-MAIN-01",
          label: "Main Electricity Meter",
          unit: "kWh",
          initialReading: eInit,
          currentReading: eInit,
          installedAt: today,
          isActive: true,
          createdAt: ts,
          updatedAt: ts
        },
        {
          id: waterMeterId,
          householdId: hhId,
          utilityAccountId: waterAccId,
          utilityType: "water",
          meterNumber: "WT-MAIN-01",
          label: "Main Water Meter",
          unit: "m3",
          initialReading: wInit,
          currentReading: wInit,
          installedAt: today,
          isActive: true,
          createdAt: ts,
          updatedAt: ts
        }
      ]);

      if (!skipOptionals && lastElecReading && Number(lastElecReading) >= 0) {
        await db.meterReadings.put({
          id: generateId("mr"),
          householdId: hhId,
          meterId: elecMeterId,
          utilityType: "electricity",
          readingDateTime: `${today}T08:00:00`,
          value: eInit,
          unit: "kWh",
          source: "onboarding",
          notes: "Initial onboarding reading",
          createdAt: ts,
          updatedAt: ts
        });
      }

      if (!skipOptionals && lastWaterReading && Number(lastWaterReading) >= 0) {
        await db.meterReadings.put({
          id: generateId("mr"),
          householdId: hhId,
          meterId: waterMeterId,
          utilityType: "water",
          readingDateTime: `${today}T08:00:00`,
          value: wInit,
          unit: "m3",
          source: "onboarding",
          notes: "Initial onboarding reading",
          createdAt: ts,
          updatedAt: ts
        });
      }

      const eb = !skipOptionals && Number(elecBudget) > 0 ? Number(elecBudget) : undefined;
      const wb = !skipOptionals && Number(waterBudget) > 0 ? Number(waterBudget) : undefined;
      if (eb || wb) {
        await db.budgets.put({
          id: generateId("bgt"),
          householdId: hhId,
          monthKey: "default",
          electricityCostBudget: eb,
          waterCostBudget: wb,
          combinedCostBudget: (eb ?? 0) + (wb ?? 0) || undefined,
          alertThresholds: [50, 75, 90, 100],
          isRecurringDefault: true,
          createdAt: ts,
          updatedAt: ts
        });
      }

      const profile = await ensureUserProfile(true);
      await db.userProfiles.update(profile.id, {
        preferredCurrency: currency,
        preferredLanguage: language,
        onboardingCompleted: true,
        updatedAt: ts
      });

      setCurrency(currency);
      setLocale(language);
      setActiveHouseholdId(hhId);

      notify("Household ready!", `${householdName.trim()} has been created locally.`);
      navigate("/");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-6 px-2">
      <div className="w-full max-w-2xl space-y-5">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <Link
              to="/welcome"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to UtilitySense Overview
            </Link>
          </div>
          <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Welcome to UtilitySense
          </h1>
          <p className="text-sm text-muted-foreground">
            Track. Understand. Control. Save. — Set up your household in under 60 seconds, completely offline-first.
          </p>
        </div>

        {/* Optional Demo Mode Card */}
        <Card className="border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                Want to explore first with realistic Sri Lankan sample data?
              </p>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
                Loads an isolated Demo Household (4 members, 12 months of CEB & NWSDB bills, appliances, meters & insights). Clear anytime.
              </p>
            </div>
            <Button
              type="button"
              variant="default"
              disabled={submitting}
              onClick={handleLoadDemo}
              className="shrink-0"
            >
              <PlayCircle className="h-4 w-4" />
              Try Demo Mode
            </Button>
          </CardContent>
        </Card>

        {/* Stepper Wizard */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>
                  Step {step} of 3:{" "}
                  {step === 1
                    ? "Household Profile"
                    : step === 2
                      ? "Utility Providers & Billing"
                      : "Budgets & Starting Readings"}
                </CardTitle>
                <CardDescription>
                  Optional fields can be skipped now and updated later in Household Settings.
                </CardDescription>
              </div>
              <div className="flex gap-1.5 shrink-0">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={`h-2 w-6 rounded-full ${
                      n <= step ? "bg-emerald-600" : "bg-muted"
                    }`}
                  />
                ))}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {step === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="hh-name">Household Name *</Label>
                  <Input
                    id="hh-name"
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                    placeholder="e.g., Colombo Home"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="hh-occupants">Number of Occupants</Label>
                  <Input
                    id="hh-occupants"
                    type="number"
                    min="1"
                    value={occupantsCount}
                    onChange={(e) => setOccupantsCount(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="hh-rooms">Number of Rooms</Label>
                  <Input
                    id="hh-rooms"
                    type="number"
                    min="1"
                    value={roomCount}
                    onChange={(e) => setRoomCount(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="hh-type">House / Apartment Type</Label>
                  <SelectNative
                    id="hh-type"
                    value={houseType}
                    onChange={(e) => setHouseType(e.target.value as HouseType)}
                  >
                    <option value="house">Detached House</option>
                    <option value="apartment">Apartment / Condominium</option>
                    <option value="duplex">Two-Story / Duplex</option>
                    <option value="annex">Annex</option>
                    <option value="other">Other</option>
                  </SelectNative>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="hh-currency">Currency</Label>
                    <SelectNative
                      id="hh-currency"
                      value={currency}
                      onChange={(e) => setLocalCurrency(e.target.value as CurrencyCode)}
                    >
                      <option value="LKR">LKR (Rs.)</option>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="INR">INR (₹)</option>
                    </SelectNative>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hh-lang">Language</Label>
                    <SelectNative
                      id="hh-lang"
                      value={language}
                      onChange={(e) => setLocalLanguage(e.target.value as LocaleCode)}
                    >
                      <option value="en">English</option>
                      <option value="si">සිංහල</option>
                      <option value="ta">தமிழ்</option>
                    </SelectNative>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="elec-prov" className="flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-amber-500" /> Electricity Provider
                  </Label>
                  <SelectNative
                    id="elec-prov"
                    value={elecProviderId}
                    onChange={(e) => setElecProviderId(e.target.value)}
                  >
                    <option value="prov_ceb">CEB / EDL (Sri Lanka)</option>
                    <option value="prov_leco">LECO (Sri Lanka)</option>
                    <option value="custom">Custom Provider</option>
                  </SelectNative>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="elec-acc">Electricity Account No. (optional)</Label>
                  <Input
                    id="elec-acc"
                    value={elecAccountNumber}
                    onChange={(e) => setElecAccountNumber(e.target.value)}
                    placeholder="e.g., 0123456789"
                  />
                </div>

                {elecProviderId === "custom" && (
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label htmlFor="custom-elec">Custom Electricity Provider Name</Label>
                    <Input
                      id="custom-elec"
                      value={customElecProviderName}
                      onChange={(e) => setCustomElecProviderName(e.target.value)}
                      placeholder="Enter provider name"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="water-prov" className="flex items-center gap-1.5">
                    <Droplets className="h-3.5 w-3.5 text-sky-500" /> Water Provider
                  </Label>
                  <SelectNative
                    id="water-prov"
                    value={waterProviderId}
                    onChange={(e) => setWaterProviderId(e.target.value)}
                  >
                    <option value="prov_nwsdb">NWSDB (National Water Supply)</option>
                    <option value="custom">Custom Water Provider</option>
                  </SelectNative>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="water-acc">Water Account No. (optional)</Label>
                  <Input
                    id="water-acc"
                    value={waterAccountNumber}
                    onChange={(e) => setWaterAccountNumber(e.target.value)}
                    placeholder="e.g., 10/045/2281/0"
                  />
                </div>

                {waterProviderId === "custom" && (
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label htmlFor="custom-water">Custom Water Provider Name</Label>
                    <Input
                      id="custom-water"
                      value={customWaterProviderName}
                      onChange={(e) => setCustomWaterProviderName(e.target.value)}
                      placeholder="Enter water provider name"
                    />
                  </div>
                )}

                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="cycle-day">Billing Cycle Start Day (1–28)</Label>
                  <Input
                    id="cycle-day"
                    type="number"
                    min="1"
                    max="28"
                    value={billingCycleStartDay}
                    onChange={(e) => setBillingCycleStartDay(e.target.value)}
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="budget-e">Monthly Electricity Budget ({currency}, optional)</Label>
                  <Input
                    id="budget-e"
                    type="number"
                    min="0"
                    value={elecBudget}
                    onChange={(e) => setElecBudget(e.target.value)}
                    placeholder="e.g., 6500"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="budget-w">Monthly Water Budget ({currency}, optional)</Label>
                  <Input
                    id="budget-w"
                    type="number"
                    min="0"
                    value={waterBudget}
                    onChange={(e) => setWaterBudget(e.target.value)}
                    placeholder="e.g., 2200"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mr-e">Last Electricity Reading (kWh, optional)</Label>
                  <Input
                    id="mr-e"
                    type="number"
                    min="0"
                    step="0.01"
                    value={lastElecReading}
                    onChange={(e) => setLastElecReading(e.target.value)}
                    placeholder="e.g., 12450"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mr-w">Last Water Reading (m³, optional)</Label>
                  <Input
                    id="mr-w"
                    type="number"
                    min="0"
                    step="0.01"
                    value={lastWaterReading}
                    onChange={(e) => setLastWaterReading(e.target.value)}
                    placeholder="e.g., 840"
                  />
                </div>
              </div>
            )}

            <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t">
              <div className="flex items-center gap-2">
                {step > 1 && (
                  <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={submitting}
                  onClick={() => handleCompleteOnboarding(true)}
                >
                  Skip optionals & finish
                </Button>

                {step < 3 ? (
                  <Button type="button" onClick={() => setStep(step + 1)}>
                    Continue <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleCompleteOnboarding(false)}
                  >
                    <Home className="h-4 w-4" />
                    Save & Start Tracking
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
