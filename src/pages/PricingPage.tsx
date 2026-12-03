import React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Check,
  Sparkles,
  Crown,
  ShieldCheck,
  Cloud,
  Users,
  ArrowLeft,
  ArrowRight,
  KeyRound,
  FlaskConical
} from "lucide-react";
import { PLAN_CATALOG, useEntitlements } from "@/services/entitlements";
import { isSupabaseConfigured } from "@/services/supabaseSync";
import { useAppStore, type PlanTier } from "@/store/useAppStore";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { ToastViewport, notify } from "@/components/shared/CommonUI";
import { cn } from "@/lib/utils";

export function PricingPage() {
  const navigate = useNavigate();
  const { households } = useHouseholdData();
  const { previewPlanTier, setPreviewPlanTier } = useAppStore();
  const entitlements = useEntitlements();

  const [billingCycle, setBillingCycle] = React.useState<"monthly" | "annual">("annual");
  const [priceCurrency, setPriceCurrency] = React.useState<"LKR" | "USD">("LKR");
  const [upgradeModalTier, setUpgradeModalTier] = React.useState<PlanTier | null>(null);

  const hasHouseholds = households.length > 0;
  const supabaseReady = isSupabaseConfigured();

  const formatPlanPrice = (tier: (typeof PLAN_CATALOG)[number]) => {
    if (tier.monthlyPriceLkr === 0) return priceCurrency === "LKR" ? "Rs. 0" : "$0";
    if (priceCurrency === "LKR") {
      const amount =
        billingCycle === "annual"
          ? Math.round(tier.annualPriceLkr / 12)
          : tier.monthlyPriceLkr;
      return `Rs. ${amount.toLocaleString("en-US")}`;
    }
    const usdAmount =
      billingCycle === "annual" ? (tier.annualPriceUsd / 12).toFixed(2) : tier.monthlyPriceUsd.toFixed(2);
    return `$${usdAmount}`;
  };

  const selectedPlanDef = PLAN_CATALOG.find((p) => p.tier === upgradeModalTier);

  return (
    <div className="space-y-8 max-w-6xl mx-auto py-4 sm:py-6 px-3 sm:px-6 overflow-x-clip">
      {!hasHouseholds && (
        <div className="flex items-center justify-between gap-2 pb-2 border-b">
          <Link to="/" className="inline-flex items-center gap-2 font-bold text-base">
            <div className="h-8 w-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </div>
            <span>UtilitySense</span>
          </Link>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => navigate("/welcome")}>
              <ArrowLeft className="h-4 w-4" /> Showcase
            </Button>
            <Button size="sm" onClick={() => navigate("/onboarding")}>
              Free Setup <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <Badge variant="success" className="px-3 py-1">
          <Crown className="h-3.5 w-3.5" /> Free Forever Locally · Optional Pro Cloud & Multi-Property
        </Badge>
        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
          Start without login. Upgrade only when you need Pro scale.
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          Essential electricity, water, OCR scanning, and tariff simulations stay free and private
          on your device forever. Pro adds verified multi-device sync, unlimited rental/family homes,
          and shared billing.
        </p>

        {/* Billing Cycle & Currency Toggles */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <div className="inline-flex rounded-xl border bg-muted/40 p-1 text-xs">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium min-h-[36px]",
                billingCycle === "monthly" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("annual")}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium min-h-[36px]",
                billingCycle === "annual" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"
              )}
            >
              Annual <span className="text-emerald-600 dark:text-emerald-400 font-semibold">· Save ~28%</span>
            </button>
          </div>

          <div className="inline-flex rounded-xl border bg-muted/40 p-1 text-xs">
            {(["LKR", "USD"] as const).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setPriceCurrency(cur)}
                className={cn(
                  "px-3 py-1.5 rounded-lg font-medium min-h-[36px]",
                  priceCurrency === cur ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"
                )}
              >
                {cur}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Pricing Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {PLAN_CATALOG.map((plan) => {
          const isCurrent = entitlements.tier === plan.tier;
          return (
            <Card
              key={plan.tier}
              className={cn(
                "flex flex-col",
                plan.highlighted && "border-emerald-600 shadow-md ring-1 ring-emerald-600/20"
              )}
            >
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  {plan.highlighted && <Badge variant="success">Popular</Badge>}
                  {isCurrent && <Badge variant="default">Active</Badge>}
                </div>
                <CardDescription className="min-h-[40px]">{plan.tagline}</CardDescription>
                <div className="pt-2">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold tabular-nums">{formatPlanPrice(plan)}</span>
                    <span className="text-xs text-muted-foreground">/ month</span>
                  </div>
                  {plan.annualPriceLkr > 0 && billingCycle === "annual" && (
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Billed annually at{" "}
                      {priceCurrency === "LKR"
                        ? `Rs. ${plan.annualPriceLkr.toLocaleString("en-US")}`
                        : `$${plan.annualPriceUsd}`}
                      /year
                    </p>
                  )}
                </div>
              </CardHeader>

              <CardContent className="flex-1 flex flex-col justify-between space-y-5">
                <ul className="space-y-2.5 text-xs sm:text-sm">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                {plan.tier === "free" ? (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => navigate(hasHouseholds ? "/" : "/onboarding")}
                  >
                    {hasHouseholds ? "Continue Using Free Local" : "Start Free Without Login"}
                  </Button>
                ) : (
                  <Button
                    variant={plan.highlighted ? "default" : "outline"}
                    className="w-full"
                    onClick={() => setUpgradeModalTier(plan.tier)}
                  >
                    <Crown className="h-4 w-4" />
                    {isCurrent ? "Manage Plan" : `Upgrade to ${plan.name}`}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* How No-Login Personalization + Secure Server Subscriptions Work Together */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Login-Free Personalization Active Now
            </CardTitle>
            <CardDescription>
              How your browser personalizes UtilitySense locally before any account exists.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs sm:text-sm text-muted-foreground">
            <div className="rounded-xl border bg-muted/30 p-3 space-y-1">
              <p className="font-semibold text-foreground">Anonymous Browser Device ID</p>
              <code className="text-xs break-all text-emerald-700 dark:text-emerald-300">
                {entitlements.deviceId}
              </code>
              <p className="text-[11px]">
                Generated locally via Web Crypto. Scopes UI preferences, dismissed insight tips, and focus modes without collecting email or passwords.
              </p>
            </div>
            <div className="rounded-xl border bg-muted/30 p-3 space-y-1">
              <p className="font-semibold text-foreground">Server-Protected Pro Verification</p>
              <p className="text-[11px]">
                Real subscriptions verify against Supabase PostgreSQL Row-Level Security (
                <code>public.subscriptions</code>, client <code>SELECT</code>-only via <code>auth.uid()</code>) populated strictly by signed PayHere / Stripe / Paddle payment webhooks.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Transparent Local Plan Preview Switcher */}
        <Card className="border-amber-200 dark:border-amber-900/60">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <FlaskConical className="h-5 w-5 text-amber-500" />
                  Developer Plan Preview Mode
                </CardTitle>
                <CardDescription>
                  Test Free household limits vs. Pro multi-property UI locally (does not simulate real payment).
                </CardDescription>
              </div>
              <Badge variant={entitlements.source === "cloud_verified" ? "success" : "warning"}>
                {entitlements.source === "cloud_verified" ? "Cloud Verified" : "Local Preview"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(["free", "pro", "family_pro"] as const).map((tier) => (
                <Button
                  key={tier}
                  type="button"
                  size="sm"
                  variant={previewPlanTier === tier ? "default" : "outline"}
                  onClick={() => {
                    setPreviewPlanTier(tier);
                    notify(
                      "Plan preview switched",
                      `Testing ${tier === "free" ? "Free Local" : tier === "pro" ? "UtilitySense Pro" : "Family & Property Pro"} UI entitlements.`
                    );
                  }}
                >
                  {tier === "free" ? "Free Local" : tier === "pro" ? "Preview Pro" : "Preview Family Pro"}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Current active tier: <strong className="text-foreground">{entitlements.definition.name}</strong> ·
              Household slots:{" "}
              <strong className="text-foreground">
                {Number.isFinite(entitlements.limits.maxRealHouseholds)
                  ? `${entitlements.limits.maxRealHouseholds} real households`
                  : "Unlimited households"}
              </strong>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Upgrade Walkthrough Dialog */}
      <Dialog open={Boolean(upgradeModalTier)} onOpenChange={(o) => !o && setUpgradeModalTier(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-emerald-600" />
              Activate {selectedPlanDef?.name}
            </DialogTitle>
            <DialogDescription>
              Zero mandatory login for Free usage. Pro cloud entitlements bind to your verified Cloud Sync account.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs sm:text-sm">
            <div className="rounded-xl border p-3.5 space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5">
                <Cloud className="h-4 w-4 text-sky-500" />
                Step 1: Connect Optional Cloud Account
              </p>
              <p className="text-muted-foreground text-xs">
                {supabaseReady
                  ? "Sign in with email or magic link on Backup & Cloud Sync so your Pro entitlement and encrypted household backups link securely across devices."
                  : "Cloud Sync (.env VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY) is currently off in offline-only mode. Connect Supabase in Backup & Sync to enable live cloud login."}
              </p>
            </div>

            <div className="rounded-xl border p-3.5 space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-emerald-600" />
                Step 2: Checkout & Webhook Verification
              </p>
              <p className="text-muted-foreground text-xs">
                Payment gateways (PayHere LKR / Stripe / Paddle) verify payments via server webhook and write your entitlement to <code>public.subscriptions</code> (SELECT-only RLS).
              </p>
            </div>

            <div className="rounded-xl border p-3.5 space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5">
                <Users className="h-4 w-4 text-amber-500" />
                Preview Features Now Without Paying
              </p>
              <p className="text-muted-foreground text-xs">
                Want to test unlimited households or Pro UI gates right now? Switch to Preview Mode immediately.
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (upgradeModalTier) setPreviewPlanTier(upgradeModalTier);
                  setUpgradeModalTier(null);
                  notify("Pro Preview Enabled", "Unlimited household preview is active locally.");
                }}
              >
                Enable Preview Mode
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setUpgradeModalTier(null);
                  navigate(hasHouseholds ? "/settings/backup" : "/onboarding");
                }}
              >
                {hasHouseholds ? "Go to Cloud Sign-In & Sync" : "Create Free Household First"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {!hasHouseholds && <ToastViewport />}
    </div>
  );
}
