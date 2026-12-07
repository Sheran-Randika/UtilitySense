"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Sparkles,
  Crown,
  ShieldCheck,
  Database,
  Users,
  ArrowLeft,
  ArrowRight,
  KeyRound
} from "lucide-react";
import { PLAN_CATALOG, useEntitlements, type PlanDefinition } from "@/services/entitlements";
import {
  fetchMyPlanRequests,
  fetchPublicPlanCatalog,
  refreshAuthSession,
  submitPlanUpgradeRequest,
  type PlanUpgradeRequestRecord
} from "@/services/backendSync";
import { useAppStore, type PlanTier } from "@/store/useAppStore";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/input";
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
  const router = useRouter();
  const { households } = useHouseholdData();
  const { authSession } = useAppStore();
  const entitlements = useEntitlements();

  const [billingCycle, setBillingCycle] = React.useState<"monthly" | "annual">("annual");
  const [priceCurrency, setPriceCurrency] = React.useState<"LKR" | "USD">("LKR");
  const [upgradeModalTier, setUpgradeModalTier] = React.useState<PlanTier | null>(null);
  const [paymentRef, setPaymentRef] = React.useState("");
  const [requestNotes, setRequestNotes] = React.useState("");
  const [submittingUpgrade, setSubmittingUpgrade] = React.useState(false);
  const [myRequests, setMyRequests] = React.useState<PlanUpgradeRequestRecord[]>([]);
  const [liveCatalog, setLiveCatalog] = React.useState<PlanDefinition[]>(PLAN_CATALOG);

  React.useEffect(() => {
    void fetchPublicPlanCatalog().then((plans) => {
      if (plans && plans.length > 0) {
        setLiveCatalog(
          plans.map((p) => ({
            tier: p.tier,
            name: p.name,
            tagline: p.tagline,
            monthlyPriceLkr: p.monthlyPriceLkr,
            annualPriceLkr: p.annualPriceLkr,
            monthlyPriceUsd: p.monthlyPriceUsd,
            annualPriceUsd: p.annualPriceUsd,
            maxRealHouseholds:
              p.maxRealHouseholds === null ? Number.POSITIVE_INFINITY : p.maxRealHouseholds,
            maxSharedMembers: p.maxSharedMembers,
            features: p.features,
            highlighted: p.highlighted
          }))
        );
      }
    });
  }, []);

  React.useEffect(() => {
    if (!authSession) return;
    void refreshAuthSession();
    void fetchMyPlanRequests().then((r) => {
      if (r.ok && r.requests) setMyRequests(r.requests);
    });
  }, [authSession?.userId]);

  const hasPendingUpgrade = myRequests.some((r) => r.status === "pending");

  const handleSubmitUpgradeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeModalTier || upgradeModalTier === "free") return;
    setSubmittingUpgrade(true);
    try {
      const res = await submitPlanUpgradeRequest({
        requestedTier: upgradeModalTier,
        billingCycle,
        paymentReference: paymentRef,
        notes: requestNotes
      });
      if (!res.ok) {
        notify("Unable to submit request", res.error ?? "Please try again.", "error");
        return;
      }
      if (res.request) {
        setMyRequests((prev) => [res.request!, ...prev]);
      }
      setPaymentRef("");
      setRequestNotes("");
      setUpgradeModalTier(null);
      notify(
        "Upgrade request submitted",
        "Your plan request is queued for Superadmin review & activation."
      );
    } finally {
      setSubmittingUpgrade(false);
    }
  };

  const hasHouseholds = households.length > 0;
  const inWorkspace = Boolean(authSession && hasHouseholds);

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

  const selectedPlanDef = liveCatalog.find((p) => p.tier === upgradeModalTier);

  return (
    <div className="space-y-8 max-w-6xl mx-auto py-4 sm:py-6 px-3 sm:px-6 overflow-x-clip">
      {!inWorkspace && (
        <div className="flex items-center justify-between gap-2 pb-2 border-b">
          <Link href="/" className="inline-flex items-center gap-2 font-bold text-base">
            <div className="h-8 w-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </div>
            <span>UtilitySense</span>
          </Link>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => router.push("/")}>
              <ArrowLeft className="h-4 w-4" /> Showcase
            </Button>
            <Button size="sm" variant="outline" onClick={() => router.push("/login")}>
              Login
            </Button>
            <Button size="sm" onClick={() => router.push("/login?tab=register")}>
              Free Setup <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <Badge variant="success" className="px-3 py-1">
          <Crown className="h-3.5 w-3.5" /> Free Core Tier · Multi-Property Plans
        </Badge>
        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
          Transparent plans for single homes and multi-property portfolios.
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          Essential electricity, water, OCR scanning, and tariff simulations stay included in your Neon
          account workspace. Upgrade when you manage more than 2 homes or shared tenant units.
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
        {liveCatalog.map((plan) => {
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
                    onClick={() => router.push(inWorkspace ? "/dashboard" : "/login?tab=register")}
                  >
                    {inWorkspace ? "Continue on Free Plan" : "Create Free Account"}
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

      {/* Account Security & Active Subscription Info */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Account Security & Neon Persistence
            </CardTitle>
            <CardDescription>
              How UtilitySense protects household credentials, bills, and financial logs.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs sm:text-sm text-muted-foreground">
            <div className="rounded-xl border bg-muted/30 p-3 space-y-1">
              <p className="font-semibold text-foreground">Authenticated Account Sessions</p>
              <p className="text-[11px]">
                Accounts authenticate using salted <code>scrypt</code> password hashes and SHA-256 bearer tokens in Neon PostgreSQL (<code>users</code> &amp; <code>user_sessions</code>), keeping every household isolated per user.
              </p>
            </div>
            <div className="rounded-xl border bg-muted/30 p-3 space-y-1">
              <p className="font-semibold text-foreground">On-Device OCR & Offline Cache</p>
              <p className="text-[11px]">
                Bill image scanning runs locally in your browser via Tesseract.js WASM while normalized records sync safely to your Neon PostgreSQL database and bill proofs upload cleanly to Cloudinary.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-emerald-200 dark:border-emerald-900/60">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Database className="h-5 w-5 text-emerald-600" />
                  Current Account Plan & Limits
                </CardTitle>
                <CardDescription>
                  Active household quota and shared collaborator allowances.
                </CardDescription>
              </div>
              <Badge variant="success">
                {entitlements.definition.name}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs sm:text-sm">
            <div className="rounded-xl border bg-muted/30 p-3 space-y-1">
              <p className="text-muted-foreground">
                Signed-in account:{" "}
                <strong className="text-foreground">
                  {entitlements.accountEmail ?? "Sign in required to manage properties"}
                </strong>
              </p>
              <p className="text-muted-foreground">
                Active tier: <strong className="text-foreground">{entitlements.definition.name}</strong> ·{" "}
                Household slots:{" "}
                <strong className="text-foreground">
                  {Number.isFinite(entitlements.limits.maxRealHouseholds)
                    ? `${households.length} / ${entitlements.limits.maxRealHouseholds} households`
                    : `${households.length} / Unlimited`}
                </strong>
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => router.push(inWorkspace ? "/settings/backup" : "/login")}
            >
              {inWorkspace ? "Open Neon Backup & Sync" : "Sign In / Create Account"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>

            {myRequests.length > 0 && (
              <div className="rounded-xl border p-3 space-y-2">
                <p className="text-xs font-semibold text-foreground">Your Plan Upgrade Requests</p>
                {myRequests.slice(0, 3).map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs border-t pt-2 first:border-t-0 first:pt-0"
                  >
                    <div>
                      <span className="font-medium capitalize">
                        {r.requestedTier === "family_pro" ? "Family & Property Pro" : "UtilitySense Pro"}
                      </span>{" "}
                      <span className="text-muted-foreground">({r.billingCycle})</span>
                      {r.adminNotes && (
                        <p className="text-[11px] text-muted-foreground mt-0.5">Admin note: {r.adminNotes}</p>
                      )}
                    </div>
                    <Badge
                      variant={
                        r.status === "approved"
                          ? "success"
                          : r.status === "rejected"
                            ? "destructive"
                            : "warning"
                      }
                      className="capitalize text-[10px]"
                    >
                      {r.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Upgrade Request Dialog */}
      <Dialog open={Boolean(upgradeModalTier)} onOpenChange={(o) => !o && setUpgradeModalTier(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-emerald-600" />
              Activate {selectedPlanDef?.name}
            </DialogTitle>
            <DialogDescription>
              Plans bind directly to your authenticated Neon PostgreSQL UtilitySense account.
            </DialogDescription>
          </DialogHeader>

          {authSession ? (
            <form onSubmit={handleSubmitUpgradeRequest} className="space-y-3 text-xs sm:text-sm">
              <div className="rounded-xl border bg-muted/30 p-3 space-y-1 text-xs">
                <p className="font-semibold text-foreground">
                  Selected Plan: {selectedPlanDef?.name} ({billingCycle === "annual" ? "Annual" : "Monthly"})
                </p>
                <p className="text-muted-foreground">
                  Includes unlimited households, multi-year analytics, and up to {selectedPlanDef?.maxSharedMembers ?? 1} collaborator seats.
                </p>
              </div>

              {hasPendingUpgrade && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                  You already have a pending upgrade request awaiting Superadmin review.
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="upgrade-payment-ref">Payment / Bank Transfer Reference (optional)</Label>
                <Input
                  id="upgrade-payment-ref"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g., SLIPS-2026-88412 or Invoice #104"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="upgrade-notes">Property / Household Details (optional)</Label>
                <Textarea
                  id="upgrade-notes"
                  value={requestNotes}
                  onChange={(e) => setRequestNotes(e.target.value)}
                  placeholder="Number of rental annexes or properties you plan to manage..."
                  rows={2}
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t">
                <Button type="button" variant="outline" onClick={() => setUpgradeModalTier(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submittingUpgrade || hasPendingUpgrade}>
                  {submittingUpgrade ? "Submitting..." : "Submit Plan Approval Request"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-3 text-xs sm:text-sm">
              <div className="rounded-xl border p-3.5 space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <Database className="h-4 w-4 text-emerald-600" />
                  Step 1: Sign In to Your UtilitySense Account
                </p>
                <p className="text-muted-foreground text-xs">
                  Register or sign in with your Neon-backed account first so plan requests and property quotas bind cleanly to your profile.
                </p>
              </div>

              <div className="rounded-xl border p-3.5 space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-emerald-600" />
                  Step 2: Superadmin Plan Activation
                </p>
                <p className="text-muted-foreground text-xs">
                  Submit a Pro or Family Pro activation request right here once signed in; once approved, your account unlocks immediately.
                </p>
              </div>

              <div className="rounded-xl border p-3.5 space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-amber-500" />
                  Multi-Property & Collaborator Scaling
                </p>
                <p className="text-muted-foreground text-xs">
                  Switch between all managed homes cleanly from the header workspace selector or Household Settings.
                </p>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t">
                <Button type="button" variant="outline" onClick={() => setUpgradeModalTier(null)}>
                  Close
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setUpgradeModalTier(null);
                    router.push("/login?tab=register");
                  }}
                >
                  Sign In / Create Account
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {!inWorkspace && <ToastViewport />}
    </div>
  );
}
