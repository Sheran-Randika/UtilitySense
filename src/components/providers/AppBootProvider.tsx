"use client";

import React from "react";
import { usePathname, useRouter } from "next/navigation";
import { ensureSystemSeeded } from "@/database/seed";
import {
  hydrateFromBackendIfLocalEmpty,
  installAutoPersistenceHooks,
  refreshAuthSession
} from "@/services/backendSync";
import { useAppStore } from "@/store/useAppStore";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { AppLayout } from "@/layouts/AppLayout";
import { DashboardPage } from "@/views/DashboardPage";
import { PricingPage } from "@/views/PricingPage";

export function AppBootProvider({ children }: { children: React.ReactNode }) {
  const { theme, setIsOffline } = useAppStore();
  const [seeded, setSeeded] = React.useState(false);
  // The public landing page needs no local database, so it renders immediately (and on the
  // server), which keeps its content visible to search engines and link previews.
  const pathname = usePathname();
  const isPublicLanding = pathname === "/";

  React.useEffect(() => {
    ensureSystemSeeded()
      .then(() => Promise.all([hydrateFromBackendIfLocalEmpty(), refreshAuthSession()]))
      .finally(() => {
        installAutoPersistenceHooks();
        setSeeded(true);
      });
  }, []);

  React.useEffect(() => {
    const root = document.documentElement;
    const apply = (dark: boolean) => root.classList.toggle("dark", dark);

    if (theme === "system") {
      const mql = window.matchMedia("(prefers-color-scheme: dark)");
      apply(mql.matches);
      const listener = (e: MediaQueryListEvent) => apply(e.matches);
      mql.addEventListener("change", listener);
      return () => mql.removeEventListener("change", listener);
    } else {
      apply(theme === "dark");
    }
  }, [theme]);

  React.useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [setIsOffline]);

  if (!seeded && !isPublicLanding) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground text-sm">
        Initializing local utility engine...
      </div>
    );
  }

  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground text-sm">
          Loading UtilitySense...
        </div>
      }
    >
      {children}
    </React.Suspense>
  );
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { authSession } = useAppStore();

  React.useEffect(() => {
    if (!authSession) {
      router.replace("/login");
    }
  }, [authSession, router]);

  if (!authSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground text-sm">
        Redirecting to login...
      </div>
    );
  }

  return <>{children}</>;
}

export function DashboardGate() {
  const router = useRouter();
  const { loading, households } = useHouseholdData();

  React.useEffect(() => {
    if (!loading && households.length === 0) {
      router.replace("/onboarding");
    }
  }, [loading, households.length, router]);

  if (loading || households.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Loading UtilitySense...
      </div>
    );
  }

  return <DashboardPage />;
}

export function PricingGate() {
  const { authSession } = useAppStore();
  const { loading, households } = useHouseholdData();

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Loading UtilitySense...
      </div>
    );
  }

  if (!authSession || households.length === 0) {
    return <PricingPage />;
  }

  return (
    <AppLayout>
      <PricingPage />
    </AppLayout>
  );
}
