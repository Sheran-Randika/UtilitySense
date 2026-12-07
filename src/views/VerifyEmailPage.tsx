"use client";

import React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  MailCheck,
  KeyRound,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Loader2,
  Sun,
  Moon
} from "lucide-react";
import { db } from "@/database/db";
import { storageRepository } from "@/repositories/storageAdapter";
import {
  pullBundleFromBackend,
  resendVerificationEmail,
  verifyEmailAccount
} from "@/services/backendSync";
import { useAppStore } from "@/store/useAppStore";
import { BrandLogo } from "@/components/BrandLogo";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { ToastViewport, notify } from "@/components/shared/CommonUI";

export function VerifyEmailPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, setTheme, setActiveHouseholdId } = useAppStore();

  const initialEmail = searchParams?.get("email") ?? "";
  const urlToken = searchParams?.get("token") ?? "";

  const [email, setEmail] = React.useState(initialEmail);
  const [code, setCode] = React.useState("");
  const [status, setStatus] = React.useState<"idle" | "verifying" | "verified" | "error">(
    urlToken ? "verifying" : "idle"
  );
  const [message, setMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");

  const finalizeSignedInRoute = React.useCallback(
    async (role?: string) => {
      await storageRepository.clearAllHouseholdData();
      setActiveHouseholdId(null);
      await pullBundleFromBackend();
      const count = await db.households.count();
      if (count > 0) {
        router.push("/dashboard");
      } else if (role === "superadmin") {
        router.push("/admin");
      } else {
        router.push("/onboarding");
      }
    },
    [router, setActiveHouseholdId]
  );

  React.useEffect(() => {
    if (!urlToken) return;
    let active = true;
    setStatus("verifying");
    void verifyEmailAccount({ token: urlToken }).then(async (res) => {
      if (!active) return;
      if (!res.ok) {
        setStatus("error");
        setMessage(res.error ?? "This verification link is invalid or expired.");
        return;
      }
      setStatus("verified");
      setMessage(`Email verified cleanly for ${res.user?.email ?? "your account"}.`);
      notify("Email verified", "Your UtilitySense account is now active.");
      await finalizeSignedInRoute(res.user?.role);
    });
    return () => {
      active = false;
    };
  }, [urlToken, finalizeSignedInRoute]);

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^\d{6}$/.test(code.trim())) {
      setStatus("error");
      setMessage("Enter your account email and the 6-digit numeric verification code.");
      return;
    }

    setBusy(true);
    setStatus("verifying");
    setMessage(null);
    try {
      const res = await verifyEmailAccount({ email: email.trim(), code: code.trim() });
      if (!res.ok) {
        setStatus("error");
        setMessage(res.error ?? "Verification failed.");
        return;
      }
      setStatus("verified");
      setMessage(`Verified ${res.user?.email ?? email.trim()} cleanly.`);
      notify("Email verified", "Welcome to UtilitySense!");
      await finalizeSignedInRoute(res.user?.role);
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim()) {
      setStatus("error");
      setMessage("Enter your email address first so we know where to send the code.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await resendVerificationEmail(email.trim());
      if (!res.ok) {
        setStatus("error");
        setMessage(res.error ?? "Unable to resend verification email.");
        return;
      }
      if (res.alreadyVerified) {
        notify("Already verified", res.message ?? "Sign in now.");
        router.push("/login");
        return;
      }
      setStatus("idle");
      setMessage(res.message ?? `A new verification code was sent to ${email.trim()}.`);
      notify("Verification email sent", `Check ${email.trim()} for your 6-digit code.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col overflow-x-clip">
      <header className="border-b bg-background/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link href="/" aria-label="UtilitySense Home" className="inline-flex items-center gap-2">
            <BrandLogo variant="full" size="md" />
          </Link>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="h-9 w-9"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button variant="outline" size="sm" onClick={() => router.push("/login")}>
              <ArrowLeft className="h-4 w-4" /> Sign In
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-3 py-8 sm:py-12">
        <Card className="w-full max-w-md">
          <CardHeader>
            <div className="flex items-center gap-2">
              {status === "verified" ? (
                <MailCheck className="h-5 w-5 text-emerald-600" />
              ) : status === "verifying" ? (
                <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
              ) : (
                <KeyRound className="h-5 w-5 text-emerald-600" />
              )}
              <h1 className="text-lg font-semibold leading-none tracking-tight">
                {status === "verified"
                  ? "Email Verified"
                  : status === "verifying" && urlToken
                    ? "Verifying Your Email..."
                    : "Verify Your Email Address"}
              </h1>
            </div>
            <CardDescription>
              Confirm your email address using the 6-digit code sent to your inbox or the link in your verification email.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {message && (
              <div
                className={
                  status === "error"
                    ? "rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
                    : "rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
                }
              >
                {status === "error" ? (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <MailCheck className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>{message}</span>
              </div>
            )}

            {status === "verified" ? (
              <Button className="w-full" onClick={() => router.push("/onboarding")}>
                Continue to UtilitySense <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <form onSubmit={handleCodeSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="verify-email">Email Address</Label>
                  <Input
                    id="verify-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="verify-code">6-Digit Verification Code</Label>
                  <Input
                    id="verify-code"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D+/g, "").slice(0, 6))}
                    placeholder="123456"
                    className="tracking-[0.35em] font-mono text-center text-base"
                    required
                  />
                </div>

                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? "Verifying..." : "Verify Email & Sign In"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={busy}
                  onClick={() => void handleResend()}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Resend Verification Email
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </main>

      <ToastViewport />
    </div>
  );
}
