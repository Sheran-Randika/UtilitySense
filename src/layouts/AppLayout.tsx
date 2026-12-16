"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  Zap,
  Droplets,
  Plus,
  Menu,
  Lightbulb,
  Gauge,
  BarChart3,
  Sliders,
  Wallet,
  CreditCard,
  AlertCircle,
  Calendar,
  FileText,
  Settings,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  WifiOff,
  Home,
  Cpu,
  Waves,
  Receipt,
  CalendarPlus,
  DoorOpen,
  Scale,
  DatabaseBackup,
  ScanLine,
  Crown,
  LogOut,
  ShieldCheck,
  Users,
  Clock,
  KeyRound,
  Package,
  MessageSquare,
  Search,
  ListOrdered,
  Clock3,
  ClipboardPen,
  Ruler,
  Target,
  ShieldQuestion,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useAppStore } from "@/store/useAppStore";
import { useEntitlements } from "@/services/entitlements";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { logoutAccount, pushBundleToBackend } from "@/services/backendSync";
import { t } from "@/locales/translations";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SelectNative } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { notify, ToastViewport } from "@/components/shared/CommonUI";
import { storageRepository } from "@/repositories/storageAdapter";

export function AppLayout({ children }: { children?: React.ReactNode } = {}) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  // Forms end in a primary Save action at the bottom; the floating add button would cover it.
  const isFormRoute = /\/(new|edit)(\/|$)/.test(pathname) || pathname.startsWith("/onboarding");
  const searchParams = useSearchParams();
  const activeAdminTab = searchParams?.get("tab") || "overview";
  const {
    theme,
    setTheme,
    locale,
    sidebarCollapsed,
    setSidebarCollapsed,
    quickAddOpen,
    setQuickAddOpen,
    isOffline,
    setActiveHouseholdId,
    authSession,
    clearAuthSession
  } = useAppStore();
  const data = useHouseholdData();
  const entitlements = useEntitlements();
  const dict = t(locale);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
  };

  const sidebarGroups = [
    {
      label: "Investigate",
      items: [
        { to: "/dashboard", label: dict.nav.dashboard, icon: LayoutDashboard, end: true },
        { to: "/investigate", label: "Analyze my bill", icon: Search },
        { to: "/insights", label: dict.nav.insights, icon: Lightbulb },
        { to: "/data-quality", label: "Estimate accuracy", icon: ShieldQuestion },
        { to: "/analytics", label: dict.nav.analytics, icon: BarChart3 }
      ]
    },
    {
      label: "Electricity",
      items: [
        { to: "/electricity", label: dict.nav.electricity, icon: Zap, end: true },
        { to: "/appliances/ranking", label: "Appliance ranking", icon: ListOrdered },
        { to: "/appliances", label: dict.nav.appliances, icon: Cpu, end: true },
        { to: "/electricity/time-of-day", label: "Time of day", icon: Clock3 },
        { to: "/rooms", label: dict.nav.rooms, icon: DoorOpen },
        { to: "/electricity/bills", label: "Electricity bills", icon: Receipt }
      ]
    },
    {
      label: "Water",
      items: [
        { to: "/water", label: dict.nav.water, icon: Droplets, end: true },
        { to: "/water-activities", label: dict.nav.waterActivities, icon: Waves },
        { to: "/leak-detection", label: dict.nav.leakDetection, icon: AlertCircle },
        { to: "/water/bills", label: "Water bills", icon: Receipt }
      ]
    },
    {
      label: "Record",
      items: [
        { to: "/usage-log", label: "Usage log", icon: ClipboardPen },
        { to: "/meters", label: dict.nav.meters, icon: Gauge },
        { to: "/measure", label: "Measurement assistant", icon: Ruler },
        { to: "/events", label: dict.nav.events, icon: CalendarPlus }
      ]
    },
    {
      label: "Reduce",
      items: [
        { to: "/simulator", label: dict.nav.simulator, icon: Sliders },
        { to: "/forecast", label: "Forecast & targets", icon: Target },
        { to: "/budgets", label: dict.nav.budgets, icon: Wallet }
      ]
    },
    {
      label: "Account & billing",
      items: [
        ...(authSession?.role === "superadmin"
          ? [{ to: "/admin", label: "Superadmin Console", icon: ShieldCheck }]
          : []),
        { to: "/payments", label: dict.nav.payments, icon: CreditCard },
        { to: "/payments/calendar", label: "Due Calendar", icon: Calendar },
        { to: "/tariffs", label: dict.nav.tariffs, icon: Scale },
        { to: "/reports", label: dict.nav.reports, icon: FileText },
        { to: "/settings/backup", label: "Backup & Restore", icon: DatabaseBackup },
        { to: "/pricing", label: "Plans & Pro", icon: Crown },
        { to: "/settings/app", label: dict.nav.settings, icon: Settings },
        { to: "/help", label: dict.nav.help, icon: HelpCircle }
      ]
    }
  ];

  const quickActions = [
    {
      title: "Analyze my electricity bill",
      subtitle: "Where did my units go?",
      icon: Search,
      tone: "text-amber-600 bg-amber-100 dark:bg-amber-950 dark:text-amber-300",
      to: "/investigate?utility=electricity"
    },
    {
      title: "Analyze my water bill",
      subtitle: "Where did my water go?",
      icon: Search,
      tone: "text-sky-600 bg-sky-100 dark:bg-sky-950 dark:text-sky-300",
      to: "/investigate?utility=water"
    },
    {
      title: "Record appliance usage",
      subtitle: "Actual hours, cycles or measured kWh",
      icon: ClipboardPen,
      tone: "text-amber-600 bg-amber-100 dark:bg-amber-950 dark:text-amber-300",
      to: "/usage-log"
    },
    {
      title: "Record meter reading",
      subtitle: "Electricity kWh or water m³",
      icon: Gauge,
      tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300",
      to: "/meters/new"
    },
    {
      title: "Add electrical appliance",
      subtitle: "Wattage and usage schedule",
      icon: Cpu,
      tone: "text-amber-600 bg-amber-100 dark:bg-amber-950 dark:text-amber-300",
      to: "/appliances/new"
    },
    {
      title: "Add water activity",
      subtitle: "Shower, laundry, tap flow rate",
      icon: Waves,
      tone: "text-sky-600 bg-sky-100 dark:bg-sky-950 dark:text-sky-300",
      to: "/water-activities/new"
    },
    {
      title: "Add a bill",
      subtitle: "Enter or scan a CEB/LECO/NWSDB bill",
      icon: ScanLine,
      tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300",
      to: "/electricity/bills/new?scan=1"
    },
    {
      title: "Investigate unusual consumption",
      subtitle: "Estimate accuracy & unexplained use",
      icon: ShieldQuestion,
      tone: "text-red-600 bg-red-100 dark:bg-red-950 dark:text-red-300",
      to: "/data-quality"
    },
    {
      title: "Simulate savings",
      subtitle: "What-if usage changes",
      icon: Sliders,
      tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300",
      to: "/simulator"
    },
    {
      title: "Log consumption event",
      subtitle: "Guests, new appliance, repair, leak",
      icon: CalendarPlus,
      tone: "text-violet-600 bg-violet-100 dark:bg-violet-950 dark:text-violet-300",
      to: "/events?action=new"
    }
  ];

  const mobileTabs = [
    { to: "/dashboard", label: dict.nav.home, icon: Home, activeClass: "text-emerald-600 dark:text-emerald-400", match: (p: string) => p === "/dashboard" },
    {
      to: "/electricity",
      label: "Electricity",
      icon: Zap,
      activeClass: "text-amber-600 dark:text-amber-400",
      match: (p: string) => p.startsWith("/electricity") || p.startsWith("/appliances") || p.startsWith("/rooms")
    },
    {
      to: "/water",
      label: "Water",
      icon: Droplets,
      activeClass: "text-sky-600 dark:text-sky-400",
      match: (p: string) => p.startsWith("/water") || p.startsWith("/leak-detection")
    },
    {
      to: "/insights",
      label: dict.nav.insights,
      icon: Lightbulb,
      activeClass: "text-emerald-600 dark:text-emerald-400",
      match: (p: string) => p.startsWith("/insights") || p.startsWith("/investigate") || p.startsWith("/data-quality")
    },
    { to: "/more", label: dict.nav.more, icon: Menu, activeClass: "text-emerald-600 dark:text-emerald-400", match: (p: string) => p.startsWith("/more") }
  ];

  const handleSignOut = async () => {
    if (authSession?.provider === "neon") {
      await pushBundleToBackend();
      await logoutAccount();
      await storageRepository.clearAllHouseholdData();
    } else {
      clearAuthSession();
    }
    setActiveHouseholdId(null);
    notify("Signed out", "Session closed cleanly.");
    router.push("/login");
  };

  const isSuperadmin = authSession?.role === "superadmin";
  const isSuperadminConsole =
    isSuperadmin && (pathname.startsWith("/admin") || data.households.length === 0);

  const superadminSidebarGroups: Array<{
    label: string;
    items: Array<{
      to: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      end?: boolean;
      tabKey?: string;
    }>;
  }> = [
    {
      label: "Platform Administration",
      items: [
        { to: "/admin", label: "Overview & Process", icon: ShieldCheck, end: true, tabKey: "overview" },
        { to: "/admin?tab=approvals", label: "Approvals Queue", icon: Clock, tabKey: "approvals" },
        { to: "/admin?tab=users", label: "All Users", icon: Users, tabKey: "users" },
        { to: "/admin?tab=permissions", label: "Permissions & Sharing", icon: KeyRound, tabKey: "permissions" },
        { to: "/admin?tab=packages", label: "Packages (Custom)", icon: Package, tabKey: "packages" },
        { to: "/admin?tab=inquiries", label: "Admin Requests", icon: MessageSquare, tabKey: "inquiries" }
      ]
    },
    {
      label: "Platform Settings",
      items: [
        { to: "/pricing", label: "Live Pricing Preview", icon: Crown },
        { to: "/login", label: "Account & Security", icon: Settings },
        ...(data.households.length > 0
          ? [{ to: "/dashboard", label: "Consumer Workspace", icon: Home }]
          : [])
      ]
    }
  ];

  const activeSidebarGroups = isSuperadminConsole ? superadminSidebarGroups : sidebarGroups;

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Collapsible Sidebar */}
      <aside
        aria-label="Primary sidebar navigation"
        className={cn(
          "no-print hidden lg:flex flex-col border-r bg-card/80 backdrop-blur-sm sticky top-0 h-screen transition-all duration-200 shrink-0",
          sidebarCollapsed ? "w-[74px]" : "w-64"
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 h-16 border-b">
          <Link
            href={isSuperadminConsole ? "/admin" : "/dashboard"}
            aria-label={isSuperadminConsole ? "UtilitySense Admin Console" : dict.appName}
            className="flex items-center gap-2.5 min-w-0"
          >
            {sidebarCollapsed ? (
              <BrandLogo variant="mark" className="h-8 w-8" />
            ) : isSuperadminConsole ? (
              <>
                <BrandLogo variant="mark" size="md" />
                <div className="min-w-0">
                  <span className="font-bold text-base tracking-tight block truncate">
                    {dict.appName}
                  </span>
                  <span className="text-[11px] font-medium text-violet-600 dark:text-violet-400 block truncate">
                    Superadmin Console
                  </span>
                </div>
              </>
            ) : (
              <BrandLogo variant="full" className="h-8" />
            )}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="h-9 w-9 shrink-0"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {activeSidebarGroups.map((group) => (
            <div key={group.label}>
              {!sidebarCollapsed && (
                <p className="px-3 mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const tabKey = "tabKey" in item ? item.tabKey : undefined;
                  const isActive = tabKey
                    ? pathname === "/admin" && activeAdminTab === tabKey
                    : item.end
                      ? pathname === item.to
                      : pathname === item.to || pathname.startsWith(`${item.to}/`);
                  return (
                    <Link
                      key={item.to}
                      href={item.to}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors min-h-[40px]",
                        isActive
                          ? isSuperadminConsole
                            ? "bg-violet-600/15 text-violet-700 dark:text-violet-300"
                            : "bg-emerald-600/10 text-emerald-700 dark:text-emerald-300"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        sidebarCollapsed && "justify-center px-2"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t space-y-2">
          {!isSuperadminConsole && (
            <Button
              onClick={() => setQuickAddOpen(true)}
              className="w-full"
              aria-label="Open quick add menu"
            >
              <Plus className="h-4 w-4" />
              {!sidebarCollapsed && <span>Quick Add</span>}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            aria-label="Sign out"
            className={cn("w-full text-muted-foreground hover:text-foreground", sidebarCollapsed && "px-0")}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Bar */}
        <header className="no-print sticky top-0 z-30 h-14 sm:h-16 border-b bg-card/90 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href={isSuperadminConsole ? "/admin" : "/dashboard"}
              aria-label={isSuperadminConsole ? "UtilitySense Admin" : dict.appName}
              className="lg:hidden flex items-center gap-2 min-w-0"
            >
              {isSuperadminConsole ? (
                <>
                  <BrandLogo variant="mark" size="sm" />
                  <span className="font-bold text-sm sm:text-base truncate">
                    UtilitySense Admin
                  </span>
                </>
              ) : (
                <BrandLogo variant="full" size="sm" />
              )}
            </Link>

            {!isSuperadminConsole && data.households.length > 0 && (
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <Home className="h-4 w-4 text-muted-foreground shrink-0" />
                <SelectNative
                  aria-label="Active household"
                  className="min-h-[38px] h-9 w-auto max-w-[230px] text-xs sm:text-sm"
                  value={data.household?.id ?? ""}
                  onChange={(e) => setActiveHouseholdId(e.target.value)}
                >
                  {data.households.map((hh) => (
                    <option key={hh.id} value={hh.id}>
                      {hh.name}
                    </option>
                  ))}
                </SelectNative>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isOffline && (
              <Badge variant="warning" className="inline-flex">
                <WifiOff className="h-3 w-3" />
                <span className="hidden sm:inline">Offline</span>
              </Badge>
            )}

            {authSession?.role === "superadmin" && (
              <Link href="/admin" className="hidden sm:inline-flex">
                <Badge variant="default" className="text-[11px] bg-violet-600 hover:bg-violet-700 text-white">
                  <ShieldCheck className="h-3 w-3" />
                  Superadmin
                </Badge>
              </Link>
            )}

            {entitlements.tier !== "free" && (
              <Link href="/pricing" className="hidden sm:inline-flex">
                <Badge variant="success" className="text-[11px]">
                  <Crown className="h-3 w-3" />
                  {entitlements.tier === "family_pro" ? "Family Pro" : "Pro"}
                </Badge>
              </Link>
            )}

            {authSession && (
              <div className="hidden md:flex items-center gap-1.5">
                <Link href="/login">
                  <Badge variant="outline" className="text-[11px] max-w-[140px] truncate">
                    {authSession.displayName}
                  </Badge>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleSignOut}
                  aria-label="Sign out top bar"
                  className="h-9 w-9 text-muted-foreground"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="h-10 w-10"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {!isSuperadminConsole && (
              <Button
                variant="outline"
                size="sm"
                className="hidden sm:inline-flex"
                onClick={() => setQuickAddOpen(true)}
              >
                <Plus className="h-4 w-4" />
                Add
              </Button>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 px-3 py-4 sm:px-6 sm:py-6 pb-40 lg:pb-8 max-w-7xl w-full mx-auto min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t bg-card/95 backdrop-blur-md safe-pb"
      >
        {isSuperadminConsole ? (
          <div className="grid grid-cols-5 items-center h-16 px-1">
            <Link
              href="/admin"
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[10px] font-medium rounded-xl",
                pathname === "/admin" && activeAdminTab === "overview"
                  ? "text-violet-600 dark:text-violet-400"
                  : "text-muted-foreground"
              )}
            >
              <ShieldCheck className="h-5 w-5" />
              <span>Overview</span>
            </Link>
            <Link
              href="/admin?tab=approvals"
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[10px] font-medium rounded-xl",
                pathname === "/admin" && activeAdminTab === "approvals"
                  ? "text-violet-600 dark:text-violet-400"
                  : "text-muted-foreground"
              )}
            >
              <Clock className="h-5 w-5" />
              <span>Approvals</span>
            </Link>
            <Link
              href="/admin?tab=users"
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[10px] font-medium rounded-xl",
                pathname === "/admin" && activeAdminTab === "users"
                  ? "text-violet-600 dark:text-violet-400"
                  : "text-muted-foreground"
              )}
            >
              <Users className="h-5 w-5" />
              <span>Users</span>
            </Link>
            <Link
              href="/admin?tab=permissions"
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[10px] font-medium rounded-xl",
                pathname === "/admin" && activeAdminTab === "permissions"
                  ? "text-violet-600 dark:text-violet-400"
                  : "text-muted-foreground"
              )}
            >
              <KeyRound className="h-5 w-5" />
              <span>Sharing</span>
            </Link>
            <Link
              href="/admin?tab=packages"
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[10px] font-medium rounded-xl",
                pathname === "/admin" && activeAdminTab === "packages"
                  ? "text-violet-600 dark:text-violet-400"
                  : "text-muted-foreground"
              )}
            >
              <Package className="h-5 w-5" />
              <span>Packages</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-5 items-center h-16 px-1">
            {mobileTabs.map((tab) => {
              const Icon = tab.icon;
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.to}
                  href={tab.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium rounded-xl",
                    active ? tab.activeClass : "text-muted-foreground"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </nav>

      {/* Floating quick-add (mobile) */}
      {!isSuperadminConsole && !isFormRoute && (
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label={dict.nav.add}
          className="no-print lg:hidden fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg hover:bg-emerald-700 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="h-6 w-6" />
        </button>
      )}

      {/* Mobile-friendly Quick-Action Menu Bottom Sheet / Dialog */}
      <Dialog open={quickAddOpen} onOpenChange={setQuickAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quick Actions</DialogTitle>
            <DialogDescription>
              Investigate a bill, record usage or readings, or add to your household inventory.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-2 mt-1 max-h-[65vh] overflow-y-auto">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.title}
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    router.push(act.to);
                  }}
                  className="flex items-center gap-3 w-full rounded-2xl border p-3 text-left hover:bg-muted/60 active:scale-[0.99] transition-all min-h-[56px]"
                >
                  <div className={cn("rounded-xl p-2.5 shrink-0", act.tone)}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{act.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{act.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <ToastViewport />
    </div>
  );
}
