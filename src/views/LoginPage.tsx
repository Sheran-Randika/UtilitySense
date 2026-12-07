"use client";

import React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { db } from "@/database/db";
import { storageRepository } from "@/repositories/storageAdapter";
import {
  Sparkles,
  LogIn,
  UserPlus,
  ArrowLeft,
  ArrowRight,
  Database,
  Sun,
  Moon,
  LogOut,
  CheckCircle2,
  AlertCircle,
  ShieldCheck
} from "lucide-react";
import {
  checkBackendHealth,
  loginAccount,
  logoutAccount,
  pullBundleFromBackend,
  pushBundleToBackend,
  registerAccount,
  type BackendHealthInfo,
} from "@/services/backendSync";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { useAppStore } from "@/store/useAppStore";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToastViewport, notify } from "@/components/shared/CommonUI";

export function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { households } = useHouseholdData();
  const {
    theme,
    setTheme,
    authSession,
    clearAuthSession,
    setActiveHouseholdId,
  } = useAppStore();

  const [tab, setTab] = React.useState<"login" | "register">(
    searchParams?.get("tab") === "register" ? "register" : "login",
  );
  const [backendHealth, setBackendHealth] =
    React.useState<BackendHealthInfo | null>(null);

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    void checkBackendHealth(true).then((h) => {
      setBackendHealth(h);
    });
  }, []);

  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");

  const routeAfterAuth = async (fallbackHouseholdCount: number, role?: string) => {
    if (fallbackHouseholdCount > 0) {
      router.push("/dashboard");
    } else if (role === "superadmin") {
      router.push("/admin");
    } else {
      router.push("/onboarding");
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg("Enter both email and password.");
      return;
    }

    setBusy(true);
    try {
      const res = await loginAccount(email.trim(), password);
      if (!res.ok) {
        setErrorMsg(res.error ?? "Sign in failed.");
        return;
      }
      await storageRepository.clearAllHouseholdData();
      setActiveHouseholdId(null);
      await pullBundleFromBackend();
      const freshCount = await db.households.count();
      notify(
        "Signed in",
        `Welcome back, ${res.user?.displayName ?? email.trim()}`,
      );
      await routeAfterAuth(freshCount, res.user?.role);
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim() || !email.trim() || password.length < 6) {
      setErrorMsg(
        "Please provide your name, valid email, and a password (at least 6 characters).",
      );
      return;
    }

    setBusy(true);
    try {
      const res = await registerAccount(name.trim(), email.trim(), password);
      if (!res.ok) {
        setErrorMsg(res.error ?? "Account creation failed.");
        return;
      }
      await storageRepository.clearAllHouseholdData();
      setActiveHouseholdId(null);
      notify(
        "Account created",
        `Welcome ${name.trim()} - personalize your household setup!`,
      );
      router.push("/onboarding");
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (authSession?.provider === "neon") {
      await pushBundleToBackend();
      await logoutAccount();
      await storageRepository.clearAllHouseholdData();
      setActiveHouseholdId(null);
    } else {
      clearAuthSession();
    }
    notify("Signed out", "Signed out cleanly.");
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col overflow-x-clip">
      {/* Compact Header */}
      <header className="border-b bg-background/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-bold text-base"
          >
            <div className="h-8 w-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
            <span>UtilitySense</span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="h-9 w-9 sm:h-10 sm:w-10"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/")}
              aria-label="Back to Landing Page"
              className="px-2.5 sm:px-3 text-xs sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="sm:hidden">Home</span>
              <span className="hidden sm:inline">Landing Page</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-3 py-8 sm:py-12">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Sign in to UtilitySense
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Sign in with your account to access your household utility
              profiles, bills, and analytics.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              <Badge variant={backendHealth?.ok ? "success" : "warning"}>
                <Database className="h-3 w-3" />
                {backendHealth?.ok
                  ? `Neon Postgres Connected`
                  : "Neon Database Not Configured"}
              </Badge>
            </div>
          </div>

          {authSession ? (
            <Card className="border-emerald-500/30">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Signed In
                  </CardTitle>
                  <Badge variant="success" className="uppercase text-[10px]">
                    {authSession.provider}
                  </Badge>
                </div>
                <CardDescription>
                  Logged in as <strong>{authSession.displayName}</strong> (
                  {authSession.email})
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {authSession.role === "superadmin" && (
                  <Button
                    className="w-full bg-violet-600 hover:bg-violet-700 text-white"
                    onClick={() => router.push("/admin")}
                  >
                    <ShieldCheck className="h-4 w-4" /> Open Superadmin Console
                  </Button>
                )}
                <Button
                  variant={authSession.role === "superadmin" ? "outline" : "default"}
                  className="w-full"
                  onClick={() =>
                    router.push(
                      households.length > 0 ? "/dashboard" : "/onboarding",
                    )
                  }
                >
                  Open UtilitySense Workspace <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={handleSignOut}
                >
                  <LogOut className="h-4 w-4" /> Sign Out
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="pb-3">
                <Tabs
                  value={tab}
                  onValueChange={(v) => {
                    setTab(v as "login" | "register");
                    setErrorMsg(null);
                  }}
                >
                  <TabsList className="w-full grid grid-cols-2">
                    <TabsTrigger value="login">
                      <LogIn className="h-3.5 w-3.5 mr-1.5" /> Sign In
                    </TabsTrigger>
                    <TabsTrigger value="register">
                      <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Create Account
                    </TabsTrigger>
                  </TabsList>

                  {errorMsg && (
                    <div className="mt-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-950/30 p-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {backendHealth && !backendHealth.ok && (
                    <div className="mt-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                      Neon Postgres <code>DATABASE_URL</code> is not configured
                      or unreachable. Set <code>DATABASE_URL</code> in{" "}
                      <code>.env.local</code> or Vercel Environment Variables.
                    </div>
                  )}

                  <TabsContent value="login">
                    <form
                      onSubmit={handleLoginSubmit}
                      className="space-y-3 pt-1"
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor="login-email">Email</Label>
                        <Input
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="login-password">Password</Label>
                        <Input
                          id="login-password"
                          type="password"
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter password"
                          required
                        />
                      </div>
                      <Button type="submit" className="w-full" disabled={busy}>
                        <LogIn className="h-4 w-4" />{" "}
                        {busy ? "Signing In..." : "Sign In"}
                      </Button>
                    </form>
                  </TabsContent>

                  <TabsContent value="register">
                    <form
                      onSubmit={handleRegisterSubmit}
                      className="space-y-3 pt-1"
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-name">Full Name *</Label>
                        <Input
                          id="reg-name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g., Your Full Name"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-email">Email *</Label>
                        <Input
                          id="reg-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-password">
                          Password (min 6 chars) *
                        </Label>
                        <Input
                          id="reg-password"
                          type="password"
                          autoComplete="new-password"
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          required
                        />
                      </div>
                      <Button type="submit" className="w-full" disabled={busy}>
                        <UserPlus className="h-4 w-4" />{" "}
                        {busy
                          ? "Creating Account..."
                          : "Create Account & Enter"}
                      </Button>
                    </form>
                  </TabsContent>
                </Tabs>
              </CardHeader>
            </Card>
          )}
        </div>
      </main>

      <ToastViewport />
    </div>
  );
}
