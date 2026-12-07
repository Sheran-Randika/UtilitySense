import React from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { ensureSystemSeeded } from "@/database/seed";
import { hydrateFromMysqlIfLocalEmpty, installAutoMysqlPersistenceHooks } from "@/services/mysqlSync";
import { useAppStore } from "@/store/useAppStore";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { AppLayout } from "@/layouts/AppLayout";
import { LandingPage } from "@/pages/LandingPage";
import { LoginPage } from "@/pages/LoginPage";
import { OnboardingPage } from "@/pages/OnboardingPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { UtilitiesHubPage } from "@/pages/UtilitiesHubPage";
import { MoreHubPage } from "@/pages/MoreHubPage";
import { ElectricityOverviewPage } from "@/pages/ElectricityOverviewPage";
import { WaterOverviewPage } from "@/pages/WaterOverviewPage";
import { BillHistoryPage } from "@/pages/BillHistoryPage";
import { BillFormPage } from "@/pages/BillFormPage";
import { AppliancesPage } from "@/pages/AppliancesPage";
import { ApplianceDetailPage } from "@/pages/ApplianceDetailPage";
import { ApplianceFormPage } from "@/pages/ApplianceFormPage";
import { RoomsPage } from "@/pages/RoomsPage";
import { WaterActivitiesPage } from "@/pages/WaterActivitiesPage";
import { WaterActivityFormPage } from "@/pages/WaterActivityFormPage";
import { MeterReadingsPage } from "@/pages/MeterReadingsPage";
import { MeterReadingFormPage } from "@/pages/MeterReadingFormPage";
import { InsightsPage } from "@/pages/InsightsPage";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { SimulatorPage } from "@/pages/SimulatorPage";
import { BudgetsPage } from "@/pages/BudgetsPage";
import { PaymentsPage } from "@/pages/PaymentsPage";
import { PaymentCalendarPage } from "@/pages/PaymentCalendarPage";
import { LeakDetectionPage } from "@/pages/LeakDetectionPage";
import { EventsTimelinePage } from "@/pages/EventsTimelinePage";
import { TariffsPage } from "@/pages/TariffsPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { HouseholdSettingsPage } from "@/pages/HouseholdSettingsPage";
import { BackupRestorePage } from "@/pages/BackupRestorePage";
import { AppSettingsPage } from "@/pages/AppSettingsPage";
import { HelpMethodologyPage } from "@/pages/HelpMethodologyPage";
import { PricingPage } from "@/pages/PricingPage";

function RequireAuth({ children }: { children?: React.ReactNode }) {
  const { authSession } = useAppStore();
  if (!authSession) {
    return <Navigate to="/login" replace />;
  }
  return <>{children ?? <Outlet />}</>;
}

function DashboardGate() {
  const { loading, households } = useHouseholdData();
  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Loading UtilitySense...
      </div>
    );
  }
  if (households.length === 0) {
    return <Navigate to="/onboarding" replace />;
  }
  return <DashboardPage />;
}

function PricingGate() {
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

export function App() {
  const { theme, setIsOffline } = useAppStore();
  const [seeded, setSeeded] = React.useState(false);

  React.useEffect(() => {
    ensureSystemSeeded()
      .then(() => hydrateFromMysqlIfLocalEmpty())
      .finally(() => {
        installAutoMysqlPersistenceHooks();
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

  if (!seeded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground text-sm">
        Initializing local utility engine...
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/welcome" element={<Navigate to="/" replace />} />
        <Route path="/landing" element={<Navigate to="/" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signin" element={<Navigate to="/login" replace />} />
        <Route path="/signup" element={<Navigate to="/login" replace />} />
        <Route path="/pricing" element={<PricingGate />} />
        <Route
          path="/onboarding"
          element={
            <RequireAuth>
              <OnboardingPage />
            </RequireAuth>
          }
        />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route path="/dashboard" element={<DashboardGate />} />
          <Route path="/utilities" element={<UtilitiesHubPage />} />
          <Route path="/more" element={<MoreHubPage />} />

          <Route path="/electricity" element={<ElectricityOverviewPage />} />
          <Route path="/electricity/bills" element={<BillHistoryPage utilityType="electricity" />} />
          <Route path="/electricity/bills/new" element={<BillFormPage utilityType="electricity" />} />
          <Route path="/electricity/bills/:id/edit" element={<BillFormPage utilityType="electricity" />} />

          <Route path="/water" element={<WaterOverviewPage />} />
          <Route path="/water/bills" element={<BillHistoryPage utilityType="water" />} />
          <Route path="/water/bills/new" element={<BillFormPage utilityType="water" />} />
          <Route path="/water/bills/:id/edit" element={<BillFormPage utilityType="water" />} />

          <Route path="/appliances" element={<AppliancesPage />} />
          <Route path="/appliances/new" element={<ApplianceFormPage />} />
          <Route path="/appliances/:id" element={<ApplianceDetailPage />} />
          <Route path="/appliances/:id/edit" element={<ApplianceFormPage />} />

          <Route path="/rooms" element={<RoomsPage />} />

          <Route path="/water-activities" element={<WaterActivitiesPage />} />
          <Route path="/water-activities/new" element={<WaterActivityFormPage />} />
          <Route path="/water-activities/:id/edit" element={<WaterActivityFormPage />} />

          <Route path="/meters" element={<MeterReadingsPage />} />
          <Route path="/meters/new" element={<MeterReadingFormPage />} />

          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/simulator" element={<SimulatorPage />} />
          <Route path="/budgets" element={<BudgetsPage />} />

          <Route path="/payments" element={<PaymentsPage />} />
          <Route path="/payments/calendar" element={<PaymentCalendarPage />} />

          <Route path="/leak-detection" element={<LeakDetectionPage />} />
          <Route path="/events" element={<EventsTimelinePage />} />
          <Route path="/tariffs" element={<TariffsPage />} />
          <Route path="/reports" element={<ReportsPage />} />

          <Route path="/settings/household" element={<HouseholdSettingsPage />} />
          <Route path="/settings/backup" element={<BackupRestorePage />} />
          <Route path="/settings/app" element={<AppSettingsPage />} />
          <Route path="/help" element={<HelpMethodologyPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
