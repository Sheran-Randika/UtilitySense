import React from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Zap,
  Droplets,
  Plus,
  Sparkles,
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
  Crown
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { useEntitlements } from "@/services/entitlements";
import { useHouseholdData } from "@/hooks/useHouseholdData";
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
import { ConfirmDialog, notify, ToastViewport } from "@/components/shared/CommonUI";
import { storageRepository } from "@/repositories/storageAdapter";

export function AppLayout({ children }: { children?: React.ReactNode } = {}) {
  const navigate = useNavigate();
  const {
    theme,
    setTheme,
    locale,
    sidebarCollapsed,
    setSidebarCollapsed,
    quickAddOpen,
    setQuickAddOpen,
    isOffline,
    setActiveHouseholdId
  } = useAppStore();
  const data = useHouseholdData();
  const entitlements = useEntitlements();
  const dict = t(locale);
  const [confirmClearDemo, setConfirmClearDemo] = React.useState(false);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
  };

  const sidebarGroups = [
    {
      label: "Overview",
      items: [
        { to: "/", label: dict.nav.dashboard, icon: LayoutDashboard, end: true },
        { to: "/insights", label: dict.nav.insights, icon: Lightbulb },
        { to: "/analytics", label: dict.nav.analytics, icon: BarChart3 }
      ]
    },
    {
      label: "Utilities",
      items: [
        { to: "/electricity", label: dict.nav.electricity, icon: Zap },
        { to: "/electricity/bills", label: "Electricity Bills", icon: Receipt },
        { to: "/appliances", label: dict.nav.appliances, icon: Cpu },
        { to: "/water", label: dict.nav.water, icon: Droplets },
        { to: "/water/bills", label: "Water Bills", icon: Receipt },
        { to: "/water-activities", label: dict.nav.waterActivities, icon: Waves },
        { to: "/meters", label: dict.nav.meters, icon: Gauge },
        { to: "/rooms", label: dict.nav.rooms, icon: DoorOpen }
      ]
    },
    {
      label: "Control & Save",
      items: [
        { to: "/budgets", label: dict.nav.budgets, icon: Wallet },
        { to: "/simulator", label: dict.nav.simulator, icon: Sliders },
        { to: "/leak-detection", label: dict.nav.leakDetection, icon: AlertCircle },
        { to: "/events", label: dict.nav.events, icon: CalendarPlus },
        { to: "/payments", label: dict.nav.payments, icon: CreditCard },
        { to: "/payments/calendar", label: "Due Calendar", icon: Calendar }
      ]
    },
    {
      label: "System",
      items: [
        { to: "/tariffs", label: dict.nav.tariffs, icon: Scale },
        { to: "/reports", label: dict.nav.reports, icon: FileText },
        { to: "/settings/backup", label: "Backup & Restore", icon: DatabaseBackup },
        { to: "/pricing", label: "Plans & Pro", icon: Crown },
        { to: "/settings/app", label: dict.nav.settings, icon: Settings },
        { to: "/help", label: dict.nav.help, icon: HelpCircle },
        { to: "/welcome", label: "App Showcase", icon: Sparkles }
      ]
    }
  ];

  const quickActions = [
    {
      title: "Scan bill (OCR & Extract)",
      subtitle: "Extract fields from photo or pasted e-bill",
      icon: ScanLine,
      tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300",
      to: "/electricity/bills/new?scan=1"
    },
    {
      title: "Add electricity bill",
      subtitle: "CEB / LECO meter bill or units",
      icon: Zap,
      tone: "text-amber-600 bg-amber-100 dark:bg-amber-950 dark:text-amber-300",
      to: "/electricity/bills/new"
    },
    {
      title: "Add water bill",
      subtitle: "NWSDB cubic metre bill",
      icon: Droplets,
      tone: "text-sky-600 bg-sky-100 dark:bg-sky-950 dark:text-sky-300",
      to: "/water/bills/new"
    },
    {
      title: "Add meter reading",
      subtitle: "Electricity kWh or water m³",
      icon: Gauge,
      tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300",
      to: "/meters/new"
    },
    {
      title: "Add electrical appliance",
      subtitle: "Wattage, duty cycle & schedule",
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
      title: "Record payment",
      subtitle: "Log bill settlement or partial pay",
      icon: CreditCard,
      tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300",
      to: "/payments?action=record"
    },
    {
      title: "Log consumption event",
      subtitle: "Guests, outage, repair, solar",
      icon: CalendarPlus,
      tone: "text-violet-600 bg-violet-100 dark:bg-violet-950 dark:text-violet-300",
      to: "/events?action=new"
    }
  ];

  const handleClearDemo = async () => {
    await storageRepository.clearDemoRecords();
    setActiveHouseholdId(null);
    notify("Demo data cleared", "Ready for your real household profile.");
    navigate("/onboarding");
  };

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
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-bold shadow-sm shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <span className="font-bold text-base tracking-tight block truncate">
                  {dict.appName}
                </span>
                <span className="text-[11px] text-muted-foreground block truncate">
                  Track · Understand · Save
                </span>
              </div>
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
          {sidebarGroups.map((group) => (
            <div key={group.label}>
              {!sidebarCollapsed && (
                <p className="px-3 mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors min-h-[40px]",
                          isActive
                            ? "bg-emerald-600/10 text-emerald-700 dark:text-emerald-300"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                          sidebarCollapsed && "justify-center px-2"
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t">
          <Button
            onClick={() => setQuickAddOpen(true)}
            className="w-full"
            aria-label="Open quick add menu"
          >
            <Plus className="h-4 w-4" />
            {!sidebarCollapsed && <span>Quick Add</span>}
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Bar */}
        <header className="no-print sticky top-0 z-30 h-14 sm:h-16 border-b bg-card/90 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link to="/" className="lg:hidden flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-emerald-600 flex items-center justify-center text-white shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <span className="font-bold text-sm sm:text-base truncate">{dict.appName}</span>
            </Link>

            {data.households.length > 0 && (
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
              <Badge variant="warning" className="hidden xs:inline-flex">
                <WifiOff className="h-3 w-3" />
                <span className="hidden sm:inline">Offline</span>
              </Badge>
            )}

            {data.household?.isDemo && (
              <Badge variant="warning" className="text-[11px]">
                Demo
              </Badge>
            )}

            {entitlements.tier !== "free" && (
              <Link to="/pricing" className="hidden sm:inline-flex">
                <Badge variant="success" className="text-[11px]">
                  <Crown className="h-3 w-3" />
                  {entitlements.tier === "family_pro" ? "Family Pro" : "Pro"}
                </Badge>
              </Link>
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

            <Button
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => setQuickAddOpen(true)}
            >
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
        </header>

        {/* Demo Mode Isolation Banner */}
        {data.household?.isDemo && (
          <div className="no-print bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900 px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-amber-900 dark:text-amber-200 font-medium">
              {dict.common.demoBanner}
            </span>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <Button
                size="sm"
                variant="outline"
                className="min-h-[36px] h-auto py-1.5 text-xs whitespace-normal text-center border-amber-300 dark:border-amber-800"
                onClick={() => navigate("/onboarding")}
              >
                Add Real Household
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="min-h-[36px] h-auto py-1.5 text-xs whitespace-normal text-center"
                onClick={() => setConfirmClearDemo(true)}
              >
                {dict.common.clearDemo}
              </Button>
            </div>
          </div>
        )}

        {/* Route Outlet */}
        <main className="flex-1 px-3 py-4 sm:px-6 sm:py-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto min-w-0">
          {children ?? <Outlet />}
        </main>
      </div>

      {/* Mobile Bottom Navigation (5 exact items: Home, Utilities, Add, Insights, More) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t bg-card/95 backdrop-blur-md safe-pb"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium rounded-xl",
                isActive ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
              )
            }
          >
            <Home className="h-5 w-5" />
            <span>{dict.nav.home}</span>
          </NavLink>

          <NavLink
            to="/utilities"
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium rounded-xl",
                isActive ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
              )
            }
          >
            <Zap className="h-5 w-5" />
            <span>{dict.nav.utilities}</span>
          </NavLink>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              aria-label={dict.nav.add}
              className="flex flex-col items-center justify-center -mt-4 h-14 w-14 rounded-2xl bg-emerald-600 text-white shadow-lg hover:bg-emerald-700 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="h-6 w-6" />
              <span className="text-[10px] font-semibold leading-none">{dict.nav.add}</span>
            </button>
          </div>

          <NavLink
            to="/insights"
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium rounded-xl",
                isActive ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
              )
            }
          >
            <Lightbulb className="h-5 w-5" />
            <span>{dict.nav.insights}</span>
          </NavLink>

          <NavLink
            to="/more"
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium rounded-xl",
                isActive ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
              )
            }
          >
            <Menu className="h-5 w-5" />
            <span>{dict.nav.more}</span>
          </NavLink>
        </div>
      </nav>

      {/* Mobile-friendly Quick-Action Menu Bottom Sheet / Dialog */}
      <Dialog open={quickAddOpen} onOpenChange={setQuickAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quick Actions</DialogTitle>
            <DialogDescription>
              Log a bill, meter reading, appliance, water activity, payment, or consumption event.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-2 mt-1">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.title}
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    navigate(act.to);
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

      <ConfirmDialog
        open={confirmClearDemo}
        onOpenChange={setConfirmClearDemo}
        title="Clear demonstration data?"
        description="This removes all sample Demo records so you can start cleanly with your real household data. Real household records are not affected."
        confirmLabel="Clear Demo Data"
        onConfirm={handleClearDemo}
      />

      <ToastViewport />
    </div>
  );
}
