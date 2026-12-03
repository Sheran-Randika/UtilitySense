import React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Sparkles,
  Zap,
  Droplets,
  ScanLine,
  Cpu,
  ShieldCheck,
  WifiOff,
  Sliders,
  AlertCircle,
  Scale,
  ArrowRight,
  PlayCircle,
  Sun,
  Moon,
  CheckCircle2,
  ChevronDown,
  MessageSquarePlus,
  Send,
  Copy,
  BarChart3,
  Languages,
  TrendingDown,
  HelpCircle,
  LayoutDashboard
} from "lucide-react";
import { DEFAULT_TARIFF_VERSIONS } from "@/config/tariffs";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { calculateWaterBill } from "@/engines/waterTariff";
import { parseBillText } from "@/services/billOcrParser";
import { seedDemoHousehold } from "@/database/seed";
import { saveInquiryToMysql, savePreferencesToMysql } from "@/services/mysqlSync";
import { useAppStore } from "@/store/useAppStore";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { formatCurrency } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/controls";
import { ToastViewport, notify } from "@/components/shared/CommonUI";

interface SavedInquiry {
  id: string;
  name: string;
  contact: string;
  propertyType: string;
  topic: string;
  message: string;
  createdAt: string;
}

const SAMPLE_BILLS: Record<"ceb" | "leco" | "nwsdb", { label: string; text: string }> = {
  ceb: {
    label: "CEB Domestic Bill",
    text: `CEB Domestic Statement
Account No: 0845123901
Billing Period: 2026-10-15 to 2026-11-14
Previous Reading: 18420
Current Reading: 18600
Units Consumed: 180 kWh
Energy Charge: 4920.00
Fixed Charge: 1500.00
SSCL: 160.50
Total Amount Payable: 6580.50
Due Date: 2026-11-28`
  },
  leco: {
    label: "LECO e-Bill SMS",
    text: `LECO e-Bill Notice
Account: 2290184712
Period: 01 Nov 2026 to 01 Dec 2026
Previous Reading: 4120
Current Reading: 4335
Energy Charge: 11262.50
Fixed Charge: 2500.00
SSCL Tax: 344.06
Total Payable: 14106.56
Due Date: 2026-12-15`
  },
  nwsdb: {
    label: "NWSDB Water Bill",
    text: `NWSDB Monthly Water Statement
Account No: 10/45/88210/01
Billing Period: 2026-11-01 to 2026-12-01
Previous Reading: 824
Current Reading: 842
Units Consumed: 18 m3
Usage Charge: 1350.00
Service Charge: 400.00
VAT: 315.00
Total Payable: 2065.00
Due Date: 2026-12-18`
  }
};

const HERO_PROFILES = [
  {
    id: "apartment",
    label: "2-Person Apartment",
    kwh: 85,
    waterM3: 9,
    topDriver: "Bedroom Inverter AC · ~34 kWh",
    savingTip: "Raise cooling setpoint by 1.5°C & eliminate standby router/TV draw (~Rs. 410/mo)."
  },
  {
    id: "family",
    label: "4-Person Family Home",
    kwh: 174,
    waterM3: 16,
    topDriver: "Master Bedroom Split AC · ~78.8 kWh",
    savingTip: "Stay below the 180 kWh cliff! Avoiding kWh 181 saves over Rs. 1,600 in flat-rate jump."
  },
  {
    id: "high",
    label: "High-AC Residence",
    kwh: 245,
    waterM3: 24,
    topDriver: "2× Split ACs + Water Pump · ~142 kWh",
    savingTip: "Shifting 2 hours/night AC & installing a low-flow showerhead cuts Rs. 6,900+/mo."
  }
] as const;

const POLL_OPTIONS = [
  {
    id: "ac_cooling",
    title: "Air conditioners & cooling bills",
    hint: "Model AC inverter duty cycles, runtime schedules, and room consumption.",
    recommendedPath: "/simulator"
  },
  {
    id: "slab_cliff",
    title: "Sudden CEB / LECO tariff slab jumps",
    hint: "Watch 60 kWh and 180 kWh cliffs in real time before your cycle closes.",
    recommendedPath: "/tariffs"
  },
  {
    id: "water_leak",
    title: "Unexplained water spikes or hidden leaks",
    hint: "Run the guided zero-use meter difference test and bucket flow calibration.",
    recommendedPath: "/leak-detection"
  },
  {
    id: "bill_tracking",
    title: "Tracking receipts, arrears & due dates",
    hint: "Scan paper or SMS bills locally with on-device OCR and track partial payments.",
    recommendedPath: "/payments"
  }
] as const;

const FAQ_ITEMS = [
  {
    q: "How are CEB, LECO, and NWSDB bills calculated?",
    a: "UtilitySense embeds verified PUCSL Domestic D-1 schedules (Jan 2025 through May/Jul/Nov 2026 decisions, prorated with floor(limit × days / 30)), Domestic ToU, LECO Pre-paid, and NWSDB Gazette 2398/19 & 2343/28 water tiers including optional 2.5% SSCL and 18% VAT."
  },
  {
    q: "Are my bill photos or household account numbers uploaded anywhere?",
    a: "No. Everything is offline-first and stored inside your browser's local IndexedDB storage. Photo OCR uses client-side Tesseract.js WASM so bill images never leave your device. Cloud synchronization with Supabase is strictly optional and disabled unless you configure your own instance."
  },
  {
    q: "Can I use UtilitySense completely offline on mobile or desktop?",
    a: "Yes. UtilitySense builds as an installable Progressive Web App (PWA). Once loaded, logging meter readings, bills, appliances, water checks, pasted e-bill parsing, and simulations work offline without an internet connection."
  },
  {
    q: "Does Demo Mode affect my real home records?",
    a: "Never. Every Demo record carries isolated demo markers and a visible banner. You can add a real household alongside it or remove all sample records in one click."
  },
  {
    q: "Can I manage multiple houses, annexes, or rental units?",
    a: "Yes. You can switch between multiple households, maintain separate CEB/LECO/NWSDB utility accounts, customize tariff rates in the UI, and export full JSON or printable PDF reports anytime."
  }
];

export function LandingPage() {
  const navigate = useNavigate();
  const { theme, setTheme, setActiveHouseholdId } = useAppStore();
  const { households } = useHouseholdData();
  const hasExistingHousehold = households.length > 0;

  const [demoLoading, setDemoLoading] = React.useState(false);

  // Interactive Hero profile switcher
  const [heroProfileId, setHeroProfileId] = React.useState<(typeof HERO_PROFILES)[number]["id"]>("family");

  // Interactive Tariff Estimator state
  const [calcTab, setCalcTab] = React.useState<"electricity" | "water">("electricity");
  const [elecUnits, setElecUnits] = React.useState(174);
  const [elecDays, setElecDays] = React.useState(30);
  const [elecPlanId, setElecPlanId] = React.useState<"plan_ceb_domestic" | "plan_leco_domestic">("plan_ceb_domestic");
  const [includeSscl, setIncludeSscl] = React.useState(true);

  const [waterM3, setWaterM3] = React.useState(16);
  const [waterDays, setWaterDays] = React.useState(30);
  const [includeVat, setIncludeVat] = React.useState(true);

  // Interactive OCR / E-Bill parser sandbox state
  const [ocrSampleKey, setOcrSampleKey] = React.useState<"ceb" | "leco" | "nwsdb">("ceb");
  const [ocrText, setOcrText] = React.useState(SAMPLE_BILLS.ceb.text);

  // Customer Priority Poll state
  const [selectedPoll, setSelectedPoll] = React.useState<string | null>(() => {
    try {
      return localStorage.getItem("utilitysense_landing_poll");
    } catch {
      return null;
    }
  });

  // Customer Inquiry / Feedback Form state
  const [inqName, setInqName] = React.useState("");
  const [inqContact, setInqContact] = React.useState("");
  const [inqProperty, setInqProperty] = React.useState("Family Home (3–5 occupants)");
  const [inqTopic, setInqTopic] = React.useState("Early Feedback / General Inquiry");
  const [inqMessage, setInqMessage] = React.useState("");
  const [submittedInquiries, setSubmittedInquiries] = React.useState<SavedInquiry[]>(() => {
    try {
      const raw = localStorage.getItem("utilitysense_landing_inquiries");
      return raw ? (JSON.parse(raw) as SavedInquiry[]) : [];
    } catch {
      return [];
    }
  });

  // FAQ state
  const [openFaq, setOpenFaq] = React.useState<number | null>(0);

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  const handleLaunchDemo = async () => {
    setDemoLoading(true);
    try {
      const demoId = await seedDemoHousehold();
      setActiveHouseholdId(demoId);
      notify("Demo Mode Activated", "Explore Perera Residence sample Sri Lankan household data.");
      navigate("/");
    } finally {
      setDemoLoading(false);
    }
  };

  // Real-time hero preview calculation
  const heroProfile = HERO_PROFILES.find((p) => p.id === heroProfileId) ?? HERO_PROFILES[1];
  const heroElec = React.useMemo(
    () =>
      calculateElectricityBill({
        units: heroProfile.kwh,
        billingDays: 30,
        versions: DEFAULT_TARIFF_VERSIONS,
        tariffPlanId: "plan_ceb_domestic",
        includeTaxes: true
      }),
    [heroProfile.kwh]
  );
  const heroWater = React.useMemo(
    () =>
      calculateWaterBill({
        unitsM3: heroProfile.waterM3,
        billingDays: 30,
        versions: DEFAULT_TARIFF_VERSIONS,
        tariffPlanId: "plan_nwsdb_domestic",
        includeVat: true
      }),
    [heroProfile.waterM3]
  );

  // Real-time interactive electricity tariff calculation
  const elecEstimate = React.useMemo(
    () =>
      calculateElectricityBill({
        units: Math.max(0, elecUnits),
        billingDays: Math.max(1, elecDays),
        versions: DEFAULT_TARIFF_VERSIONS,
        tariffPlanId: elecPlanId,
        includeTaxes: includeSscl
      }),
    [elecUnits, elecDays, elecPlanId, includeSscl]
  );

  const elecReducedEstimate = React.useMemo(
    () =>
      calculateElectricityBill({
        units: Math.max(0, Math.round(elecUnits * 0.9)),
        billingDays: Math.max(1, elecDays),
        versions: DEFAULT_TARIFF_VERSIONS,
        tariffPlanId: elecPlanId,
        includeTaxes: includeSscl
      }),
    [elecUnits, elecDays, elecPlanId, includeSscl]
  );

  // Real-time interactive water tariff calculation
  const waterEstimate = React.useMemo(
    () =>
      calculateWaterBill({
        unitsM3: Math.max(0, waterM3),
        billingDays: Math.max(1, waterDays),
        versions: DEFAULT_TARIFF_VERSIONS,
        tariffPlanId: "plan_nwsdb_domestic",
        includeVat
      }),
    [waterM3, waterDays, includeVat]
  );

  // Real-time OCR parser sandbox output
  const parsedOcrDemo = React.useMemo(() => parseBillText(ocrText), [ocrText]);

  const handleSelectPoll = (optionId: string) => {
    setSelectedPoll(optionId);
    try {
      localStorage.setItem("utilitysense_landing_poll", optionId);
    } catch {
      // Ignore storage quota errors
    }
    const state = useAppStore.getState();
    void savePreferencesToMysql({
      deviceId: state.deviceId,
      personalFocus: state.personalFocus,
      dismissedInsightIds: state.dismissedInsightIds,
      activeHouseholdId: state.activeHouseholdId
    });
    notify("Preference saved", "Tailored UtilitySense insight highlighted below.");
  };

  const handleSubmitInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inqName.trim() || !inqMessage.trim()) {
      notify("Missing required details", "Please provide your name and message before submitting.", "error");
      return;
    }

    const nextItem: SavedInquiry = {
      id: `inq_${Date.now()}`,
      name: inqName.trim(),
      contact: inqContact.trim(),
      propertyType: inqProperty,
      topic: inqTopic,
      message: inqMessage.trim(),
      createdAt: new Date().toISOString()
    };

    const updated = [nextItem, ...submittedInquiries].slice(0, 10);
    setSubmittedInquiries(updated);
    try {
      localStorage.setItem("utilitysense_landing_inquiries", JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors
    }

    setInqName("");
    setInqContact("");
    setInqMessage("");
    void saveInquiryToMysql({
      ...nextItem,
      deviceId: useAppStore.getState().deviceId
    });
    notify("Inquiry Saved", "Thank you! Your feedback summary is recorded and synced when MySQL backend is active.");
  };

  const handleCopyLatestInquiry = async (inq: SavedInquiry) => {
    const summary = `UtilitySense Customer Inquiry\nName: ${inq.name}\nContact: ${inq.contact || "Not provided"}\nProperty: ${inq.propertyType}\nTopic: ${inq.topic}\nMessage: ${inq.message}\nDate: ${inq.createdAt}`;
    try {
      await navigator.clipboard.writeText(summary);
      notify("Copied to clipboard", "Inquiry details copied cleanly.");
    } catch {
      notify("Clipboard unavailable", "Select and copy the inquiry text directly.", "info");
    }
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const activePollItem = POLL_OPTIONS.find((p) => p.id === selectedPoll);

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-clip">
      {/* Top Sticky Landing Navigation */}
      <header className="no-print sticky top-0 z-40 border-b bg-background/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-1.5 sm:gap-2">
          <Link to={hasExistingHousehold ? "/" : "/welcome"} className="flex items-center gap-2 min-w-0 shrink-0">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-sm sm:text-base tracking-tight block whitespace-nowrap">UtilitySense</span>
              <span className="text-[11px] text-muted-foreground hidden sm:block truncate">
                Track · Understand · Control · Save
              </span>
            </div>
          </Link>

          <nav aria-label="Landing page sections" className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => scrollToSection("calculator")}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Bill Estimator
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("scanner-demo")}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              OCR Demo
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("features")}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("faq")}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              FAQ
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("contact")}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Feedback
            </button>
            <Link
              to="/pricing"
              className="text-emerald-700 dark:text-emerald-300 hover:underline font-semibold transition-colors"
            >
              Plans &amp; Pro
            </Link>
          </nav>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="h-9 w-9 sm:h-10 sm:w-10"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {hasExistingHousehold ? (
              <Button size="sm" className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 text-xs sm:text-sm" onClick={() => navigate("/")}>
                <LayoutDashboard className="h-4 w-4" />
                <span>Dashboard</span>
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={demoLoading}
                  onClick={handleLaunchDemo}
                  className="hidden sm:inline-flex min-h-[40px]"
                >
                  <PlayCircle className="h-4 w-4" />
                  <span>Try Live Demo</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => navigate("/onboarding")}
                  className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 text-xs sm:text-sm"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative border-b bg-gradient-to-b from-emerald-500/5 via-background to-background">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-10 sm:py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-6 xl:col-span-7 space-y-6 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success" className="px-3 py-1 text-xs">
                    <Sparkles className="h-3.5 w-3.5" />
                    Smart Home Utility Manager · Sri Lanka & Beyond
                  </Badge>
                  <Badge variant="outline" className="px-3 py-1 text-xs">
                    Offline-First PWA
                  </Badge>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15]">
                  Know where every{" "}
                  <span className="text-amber-600 dark:text-amber-400">kWh</span> and{" "}
                  <span className="text-sky-600 dark:text-sky-400">litre</span> goes before your bill arrives.
                </h1>

                <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
                  UtilitySense helps households track electricity and water meters, scan official bills
                  on-device, uncover hidden AC or leak costs, and prevent surprise PUCSL & NWSDB tariff
                  jumps — with zero subscription fees and 100% private local storage.
                </p>

                <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => navigate(hasExistingHousehold ? "/" : "/onboarding")}
                    className="w-full sm:w-auto"
                  >
                    {hasExistingHousehold ? "Open My Dashboard" : "Start Free Setup"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    disabled={demoLoading}
                    onClick={handleLaunchDemo}
                    className="w-full sm:w-auto"
                  >
                    <PlayCircle className="h-4 w-4 text-emerald-600" />
                    <span>{demoLoading ? "Loading Demo..." : "Launch Interactive Demo"}</span>
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="ghost"
                    onClick={() => scrollToSection("calculator")}
                    className="w-full sm:w-auto"
                  >
                    Try Bill Estimator ↓
                  </Button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="rounded-xl border bg-card/80 p-3">
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">CEB & LECO</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">PUCSL May–Nov 2026 rates verified</p>
                  </div>
                  <div className="rounded-xl border bg-card/80 p-3">
                    <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">NWSDB Water</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Gazette 2398/19 tiered water math</p>
                  </div>
                  <div className="rounded-xl border bg-card/80 p-3">
                    <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">On-Device OCR</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Tesseract.js WASM, private images</p>
                  </div>
                  <div className="rounded-xl border bg-card/80 p-3">
                    <p className="text-xs font-semibold">en · si · ta</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Localized multi-household PWA</p>
                  </div>
                </div>
              </div>

              {/* Right Column: Interactive Sample Snapshot Card */}
              <div className="lg:col-span-6 xl:col-span-5 min-w-0">
                <Card className="border-emerald-500/20 shadow-lg bg-card">
                  <CardHeader className="pb-3 border-b">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">Interactive Household Preview</CardTitle>
                        <CardDescription>Click a household profile to inspect real PUCSL + NWSDB projections</CardDescription>
                      </div>
                      <Badge variant="success">Live Math</Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {HERO_PROFILES.map((prof) => (
                        <button
                          key={prof.id}
                          type="button"
                          onClick={() => setHeroProfileId(prof.id)}
                          className={cn(
                            "px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors min-h-[36px]",
                            heroProfileId === prof.id
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-muted/40 hover:bg-muted text-foreground"
                          )}
                        >
                          {prof.label}
                        </button>
                      ))}
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
                        <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                          <span>Est. Electricity ({heroProfile.kwh} kWh)</span>
                          <Zap className="h-4 w-4 text-amber-500 shrink-0" />
                        </div>
                        <p className="text-xl font-bold tabular-nums mt-1">
                          {formatCurrency(heroElec.totalBill, "LKR")}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                          {heroElec.selectedBandName}
                        </p>
                      </div>

                      <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3.5">
                        <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                          <span>Est. Water ({heroProfile.waterM3} m³)</span>
                          <Droplets className="h-4 w-4 text-sky-500 shrink-0" />
                        </div>
                        <p className="text-xl font-bold tabular-nums mt-1">
                          {formatCurrency(heroWater.totalBill, "LKR")}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                          Inc. Rs. {heroWater.serviceCharge.toFixed(0)} service + 18% VAT
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border p-3.5 bg-muted/30 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">Combined 30-Day Utility Total</span>
                        <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {formatCurrency(heroElec.totalBill + heroWater.totalBill, "LKR")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">Top Modeled Load</span>
                        <span className="font-medium truncate">{heroProfile.topDriver}</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex items-start gap-2.5">
                      <TrendingDown className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div className="text-xs leading-relaxed">
                        <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                          Actionable Recommendation:{" "}
                        </span>
                        <span className="text-foreground/90">{heroProfile.savingTip}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Customer Tool #1: Live Utility Bill & Tariff Slab Calculator */}
        <section id="calculator" className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-6">
          <div className="max-w-2xl space-y-2">
            <Badge variant="electricity">Interactive Utility Sandbox</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Calculate your CEB, LECO, or NWSDB bill in real time
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Drag the sliders to test day-prorated billing cycles and spot tariff cliff jumps before
              they hit your wallet. Powered by UtilitySense&apos;s verified engine.
            </p>
          </div>

          <Tabs value={calcTab} onValueChange={(v) => setCalcTab(v as "electricity" | "water")}>
            <TabsList>
              <TabsTrigger value="electricity">
                <Zap className="h-4 w-4 mr-1.5 text-amber-500" /> Electricity (CEB / LECO)
              </TabsTrigger>
              <TabsTrigger value="water">
                <Droplets className="h-4 w-4 mr-1.5 text-sky-500" /> Water (NWSDB)
              </TabsTrigger>
            </TabsList>

            <TabsContent value="electricity">
              <Card>
                <CardContent className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 space-y-5 min-w-0">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="landing-elec-kwh">Monthly Electricity Usage (kWh)</Label>
                        <span className="text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">
                          {elecUnits} kWh
                        </span>
                      </div>
                      <input
                        id="landing-elec-kwh"
                        aria-label="Monthly electricity usage kWh"
                        type="range"
                        min={0}
                        max={350}
                        step={1}
                        value={elecUnits}
                        onChange={(e) => setElecUnits(Number(e.target.value))}
                        className="w-full accent-amber-500 cursor-pointer h-2 rounded-lg"
                      />
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {[45, 60, 90, 150, 180, 185, 250].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setElecUnits(preset)}
                            className={cn(
                              "px-2.5 py-1 rounded-lg border text-xs font-medium min-h-[34px] transition-colors",
                              elecUnits === preset
                                ? "bg-amber-500 text-white border-amber-500"
                                : "hover:bg-muted"
                            )}
                          >
                            {preset} kWh
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="landing-elec-provider">Utility Provider</Label>
                        <SelectNative
                          id="landing-elec-provider"
                          value={elecPlanId}
                          onChange={(e) =>
                            setElecPlanId(e.target.value as "plan_ceb_domestic" | "plan_leco_domestic")
                          }
                        >
                          <option value="plan_ceb_domestic">CEB Domestic (PUCSL D-1)</option>
                          <option value="plan_leco_domestic">LECO Domestic (PUCSL D-1)</option>
                        </SelectNative>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="landing-elec-days">Billing Days</Label>
                        <Input
                          id="landing-elec-days"
                          type="number"
                          min={15}
                          max={45}
                          value={elecDays}
                          onChange={(e) => setElecDays(Math.max(15, Math.min(45, Number(e.target.value) || 30)))}
                        />
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer">
                      <div>
                        <p className="text-sm font-medium">Include Retail 2.5% SSCL</p>
                        <p className="text-xs text-muted-foreground">
                          Toggle off to match PUCSL&apos;s pre-tax calculator or on for CEB/LECO retail bills.
                        </p>
                      </div>
                      <Switch checked={includeSscl} onCheckedChange={setIncludeSscl} />
                    </label>

                    {elecUnits > 180 && (
                      <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs space-y-1">
                        <p className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          Above 180 kWh Cliff Detected
                        </p>
                        <p className="text-amber-800 dark:text-amber-300">
                          Under PUCSL domestic rules, crossing 180 kWh re-rates ALL initial 180 units flat
                          at Rs. 32.50/kWh + Rs. 2,500 fixed. Trimming consumption by 10% lowers this bill by{" "}
                          <strong>{formatCurrency(elecEstimate.totalBill - elecReducedEstimate.totalBill, "LKR")}</strong>!
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-6 rounded-2xl border bg-muted/20 p-4 sm:p-5 space-y-4 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-muted-foreground">Estimated Total Electricity Bill</p>
                        <p className="text-3xl font-bold tabular-nums">
                          {formatCurrency(elecEstimate.totalBill, "LKR")}
                        </p>
                      </div>
                      <Badge variant="electricity">{elecEstimate.selectedBandName}</Badge>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-xs">
                      <div className="rounded-xl border bg-card p-3">
                        <p className="text-muted-foreground">Energy Charge</p>
                        <p className="font-semibold tabular-nums mt-0.5">
                          {formatCurrency(elecEstimate.energyCharge, "LKR")}
                        </p>
                      </div>
                      <div className="rounded-xl border bg-card p-3">
                        <p className="text-muted-foreground">Fixed Charge</p>
                        <p className="font-semibold tabular-nums mt-0.5">
                          {formatCurrency(elecEstimate.fixedCharge, "LKR")}
                        </p>
                      </div>
                      <div className="rounded-xl border bg-card p-3">
                        <p className="text-muted-foreground">SSCL (2.5%)</p>
                        <p className="font-semibold tabular-nums mt-0.5">
                          {formatCurrency(elecEstimate.taxesAndLevies, "LKR")}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Prorated Slab Breakdown ({elecDays} days)
                      </p>
                      {elecEstimate.blocks.map((b) => (
                        <div
                          key={b.label}
                          className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium">{b.label}</span>
                          <span className="text-muted-foreground shrink-0 tabular-nums">
                            {b.unitsInBlock.toFixed(0)} × Rs. {b.ratePerUnit.toFixed(2)} ={" "}
                            <strong className="text-foreground">{formatCurrency(b.charge, "LKR")}</strong>
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs">
                      <span className="text-muted-foreground">
                        Avg rate: <strong>Rs. {elecEstimate.effectiveRatePerKwh.toFixed(2)}/kWh</strong> ·
                        Next 1 kWh: <strong>Rs. {elecEstimate.marginalRatePerKwh.toFixed(2)}</strong>
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => navigate(hasExistingHousehold ? "/simulator" : "/onboarding")}
                      >
                        Track & Optimize This →
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="water">
              <Card>
                <CardContent className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 space-y-5 min-w-0">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="landing-water-m3">Monthly Water Usage (Cubic Metres m³)</Label>
                        <span className="text-lg font-bold tabular-nums text-sky-600 dark:text-sky-400">
                          {waterM3} m³ ({(waterM3 * 1000).toLocaleString()} L)
                        </span>
                      </div>
                      <input
                        id="landing-water-m3"
                        aria-label="Monthly water usage m3"
                        type="range"
                        min={0}
                        max={45}
                        step={1}
                        value={waterM3}
                        onChange={(e) => setWaterM3(Number(e.target.value))}
                        className="w-full accent-sky-500 cursor-pointer h-2 rounded-lg"
                      />
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {[
                          { label: "2 People (10 m³)", val: 10 },
                          { label: "4 People (16 m³)", val: 16 },
                          { label: "Garden + Family (24 m³)", val: 24 },
                          { label: "High / Leak Check (34 m³)", val: 34 }
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setWaterM3(preset.val)}
                            className={cn(
                              "px-2.5 py-1 rounded-lg border text-xs font-medium min-h-[34px] transition-colors",
                              waterM3 === preset.val
                                ? "bg-sky-500 text-white border-sky-500"
                                : "hover:bg-muted"
                            )}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="landing-water-days">Billing Days (Proportional Proration)</Label>
                      <Input
                        id="landing-water-days"
                        type="number"
                        min={15}
                        max={45}
                        value={waterDays}
                        onChange={(e) => setWaterDays(Math.max(15, Math.min(45, Number(e.target.value) || 30)))}
                      />
                    </div>

                    <label className="flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer">
                      <div>
                        <p className="text-sm font-medium">Include 18% VAT (SSCL-Exempt)</p>
                        <p className="text-xs text-muted-foreground">
                          NWSDB domestic water supply is exempt from SSCL and charges 18% VAT on usage + service.
                        </p>
                      </div>
                      <Switch checked={includeVat} onCheckedChange={setIncludeVat} />
                    </label>
                  </div>

                  <div className="lg:col-span-6 rounded-2xl border bg-muted/20 p-4 sm:p-5 space-y-4 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-muted-foreground">Estimated Total Water Bill (Gazette 2398/19)</p>
                        <p className="text-3xl font-bold tabular-nums">
                          {formatCurrency(waterEstimate.totalBill, "LKR")}
                        </p>
                      </div>
                      <Badge variant="water">{waterEstimate.tariffVersionLabel}</Badge>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-xs">
                      <div className="rounded-xl border bg-card p-3">
                        <p className="text-muted-foreground">Usage Charge</p>
                        <p className="font-semibold tabular-nums mt-0.5">
                          {formatCurrency(waterEstimate.usageCharge, "LKR")}
                        </p>
                      </div>
                      <div className="rounded-xl border bg-card p-3">
                        <p className="text-muted-foreground">Service Charge</p>
                        <p className="font-semibold tabular-nums mt-0.5">
                          {formatCurrency(waterEstimate.serviceCharge, "LKR")}
                        </p>
                      </div>
                      <div className="rounded-xl border bg-card p-3">
                        <p className="text-muted-foreground">VAT (18%)</p>
                        <p className="font-semibold tabular-nums mt-0.5">
                          {formatCurrency(waterEstimate.vatAmount, "LKR")}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        NWSDB Block Breakdown ({waterDays} days)
                      </p>
                      {waterEstimate.blocks.map((b) => (
                        <div
                          key={b.label}
                          className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium">{b.label}</span>
                          <span className="text-muted-foreground shrink-0 tabular-nums">
                            {b.unitsInBlock.toFixed(1)} m³ × Rs. {b.ratePerUnit.toFixed(0)} ={" "}
                            <strong className="text-foreground">{formatCurrency(b.charge, "LKR")}</strong>
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs">
                      <span className="text-muted-foreground">
                        Avg: <strong>Rs. {waterEstimate.effectiveRatePerM3.toFixed(2)}/m³</strong> (
                        <strong>Rs. {(waterEstimate.effectiveRatePerM3 / 1000).toFixed(3)}/L</strong>)
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => navigate(hasExistingHousehold ? "/leak-detection" : "/onboarding")}
                      >
                        Check Household Water →
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </section>

        {/* Interactive Customer Tool #2: Live Bill Scanner / E-Bill Parser Preview */}
        <section id="scanner-demo" className="border-y bg-muted/25">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <Badge variant="success">
                  <ScanLine className="h-3.5 w-3.5" /> On-Device Bill Scan & Extraction
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  Test our bill scanner extraction right here
                </h2>
                <p className="text-sm sm:text-base text-muted-foreground">
                  Pick a Sri Lankan bill format or paste any SMS / e-bill text below to watch UtilitySense
                  extract readings, units, charges, and taxes with an editable confirmation workflow.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  if (hasExistingHousehold) {
                    navigate("/electricity/bills/new?scan=1");
                  } else {
                    await handleLaunchDemo();
                    navigate("/electricity/bills/new?scan=1");
                  }
                }}
              >
                <ScanLine className="h-4 w-4 text-emerald-600" />
                Open Camera / Photo OCR
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <Card className="lg:col-span-6">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">1. Sample or Paste Official Bill Text</CardTitle>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(Object.keys(SAMPLE_BILLS) as Array<"ceb" | "leco" | "nwsdb">).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setOcrSampleKey(key);
                          setOcrText(SAMPLE_BILLS[key].text);
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg border text-xs font-medium min-h-[34px] transition-colors",
                          ocrSampleKey === key
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-background hover:bg-muted"
                        )}
                      >
                        {SAMPLE_BILLS[key].label}
                      </button>
                    ))}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Label htmlFor="landing-ocr-text" className="sr-only">
                    Bill text to extract
                  </Label>
                  <Textarea
                    id="landing-ocr-text"
                    rows={8}
                    value={ocrText}
                    onChange={(e) => setOcrText(e.target.value)}
                    className="font-mono text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    Private by design: image OCR (Tesseract.js WASM) and text parsing run strictly inside your browser.
                  </p>
                </CardContent>
              </Card>

              <Card className="lg:col-span-6">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      2. Extracted Confirmation Preview
                    </CardTitle>
                    {parsedOcrDemo.fields.detectedProvider && (
                      <Badge variant="success">
                        Detected: {parsedOcrDemo.fields.detectedProvider}
                      </Badge>
                    )}
                  </div>
                  <CardDescription>
                    Every extracted value stays editable before saving; missing fields stay blank.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  {[
                    { label: "Utility", value: parsedOcrDemo.fields.detectedUtility ?? "—" },
                    { label: "Account No.", value: parsedOcrDemo.fields.accountNumber ?? "—" },
                    { label: "Due Date", value: parsedOcrDemo.fields.dueDate ?? "—" },
                    {
                      label: "Prev Reading",
                      value:
                        parsedOcrDemo.fields.previousReading !== undefined
                          ? String(parsedOcrDemo.fields.previousReading)
                          : "—"
                    },
                    {
                      label: "Curr Reading",
                      value:
                        parsedOcrDemo.fields.currentReading !== undefined
                          ? String(parsedOcrDemo.fields.currentReading)
                          : "—"
                    },
                    {
                      label: "Units Consumed",
                      value:
                        parsedOcrDemo.fields.consumedUnits !== undefined
                          ? String(parsedOcrDemo.fields.consumedUnits)
                          : "—"
                    },
                    {
                      label: "Energy / Usage",
                      value:
                        parsedOcrDemo.fields.energyOrUsageCharge !== undefined
                          ? formatCurrency(parsedOcrDemo.fields.energyOrUsageCharge, "LKR")
                          : "—"
                    },
                    {
                      label: "Fixed / Service",
                      value:
                        parsedOcrDemo.fields.fixedOrServiceCharge !== undefined
                          ? formatCurrency(parsedOcrDemo.fields.fixedOrServiceCharge, "LKR")
                          : "—"
                    },
                    {
                      label: "Taxes / Levies",
                      value:
                        parsedOcrDemo.fields.taxesAndLevies !== undefined
                          ? formatCurrency(parsedOcrDemo.fields.taxesAndLevies, "LKR")
                          : "—"
                    }
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border bg-background p-2.5">
                      <p className="text-[11px] text-muted-foreground">{item.label}</p>
                      <p className="font-semibold tabular-nums mt-0.5 truncate">{item.value}</p>
                    </div>
                  ))}
                  <div className="col-span-2 sm:col-span-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 flex items-center justify-between">
                    <span className="text-xs font-medium">Detected Total Payable</span>
                    <span className="text-base font-bold tabular-nums">
                      {parsedOcrDemo.fields.totalPayable !== undefined
                        ? formatCurrency(parsedOcrDemo.fields.totalPayable, "LKR")
                        : "—"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Core Platform Capabilities Bento Grid */}
        <section id="features" className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-8">
          <div className="max-w-2xl space-y-2">
            <Badge variant="default">Complete Utility Suite</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Built to explain bills, not just store numbers
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Every module shares validated tariff and consumption math so recommendations add up cleanly.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                icon: ScanLine,
                tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300",
                title: "Local OCR Bill & Meter Capture",
                desc: "Photograph paper bills or utility meter dials, extract figures locally via Tesseract.js WASM, review cleanly, and attach up to 5 MB receipts offline."
              },
              {
                icon: Cpu,
                tone: "text-amber-600 bg-amber-100 dark:bg-amber-950/70 dark:text-amber-300",
                title: "Appliance & Room Profiler",
                desc: "26 preset categories with duty cycles, per-cycle loads, annual label kWh, separated standby hours, and multi-unit grouping (e.g., 10× 9W LED bulbs)."
              },
              {
                icon: BarChart3,
                tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300",
                title: "Honest Bill Variance Explanations",
                desc: "Separates daily consumption shifts, cycle length differences, tariff slab jumps, and prior arrears—never blaming unexplained units on theft or confirmed leaks."
              },
              {
                icon: Droplets,
                tone: "text-sky-600 bg-sky-100 dark:bg-sky-950/70 dark:text-sky-300",
                title: "Water Calibration & Leak Assistant",
                desc: "Convert bucket fill seconds to L/min, avoid household-vs-occupant double counting, and run guided zero-use meter checks for hidden leaks."
              },
              {
                icon: Sliders,
                tone: "text-violet-600 bg-violet-100 dark:bg-violet-950/70 dark:text-violet-300",
                title: "What-If Savings Simulator",
                desc: "Test AC runtime trims, fan/LED swaps, and low-flow fixtures against full PUCSL & NWSDB marginal slab math without touching real records."
              },
              {
                icon: Languages,
                tone: "text-sky-600 bg-sky-100 dark:bg-sky-950/70 dark:text-sky-300",
                title: "Offline PWA · Multi-Language · Sync",
                desc: "Ready for English, Sinhala, and Tamil, light/dark themes, CSV/PDF reports, JSON backups, and strictly opt-in Supabase synchronization."
              }
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <Card key={feat.title} className="hover:border-primary/40 transition-colors">
                  <CardContent className="p-5 space-y-3">
                    <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center", feat.tone)}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-semibold text-base">{feat.title}</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{feat.desc}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section className="border-y bg-muted/20">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-8">
            <div className="max-w-2xl space-y-2">
              <Badge variant="outline">3 Simple Steps</Badge>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Start saving from your very next billing cycle
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  step: "01",
                  title: "Configure or Launch Demo",
                  desc: "Select CEB/LECO & NWSDB (or custom utility providers), set optional budgets, or explore 12 months of isolated Sri Lankan demo records immediately."
                },
                {
                  step: "02",
                  title: "Scan Bills & Map Your Home",
                  desc: "Log meter readings, extract bill lines with local OCR, group bulbs/fans/ACs by room, and calibrate shower & tap flows."
                },
                {
                  step: "03",
                  title: "Catch Cliffs, Leaks & Wastage",
                  desc: "Track mid-cycle forecasts cleanly, settle bills with partial payments, and test realistic changes in the What-If Simulator."
                }
              ].map((s) => (
                <Card key={s.step}>
                  <CardContent className="p-5 space-y-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white text-xs font-bold">
                      {s.step}
                    </span>
                    <h3 className="font-semibold text-base pt-1">{s.title}</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Customer Engagement & Inquiry Section */}
        <section id="contact" className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-6">
          <div className="max-w-2xl space-y-2">
            <Badge variant="default">
              <MessageSquarePlus className="h-3.5 w-3.5" /> Customer Interactions & Feedback
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Tell us what utility challenge matters most in your home
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Select your biggest bill challenge for an instant recommendation, or record a custom provider
              request, tariff question, or feedback note locally in your browser.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Interactive Priority Poll */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-base">Quick Utility Focus Selector</CardTitle>
                <CardDescription>
                  Tap the area you want to optimize first to unlock a direct tool shortcut.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {POLL_OPTIONS.map((opt) => {
                  const chosen = selectedPoll === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectPoll(opt.id)}
                      className={cn(
                        "w-full text-left rounded-xl border p-3.5 transition-all min-h-[56px]",
                        chosen
                          ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40"
                          : "hover:bg-muted/50"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{opt.title}</span>
                        {chosen && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{opt.hint}</p>
                    </button>
                  );
                })}

                {activePollItem && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-2 mt-2">
                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      Recommended Next Action
                    </p>
                    <p className="text-xs text-muted-foreground">{activePollItem.hint}</p>
                    <Button
                      type="button"
                      size="sm"
                      className="w-full"
                      onClick={async () => {
                        if (hasExistingHousehold) {
                          navigate(activePollItem.recommendedPath);
                        } else {
                          await handleLaunchDemo();
                          navigate(activePollItem.recommendedPath);
                        }
                      }}
                    >
                      Open Recommended Tool in {hasExistingHousehold ? "App" : "Demo"}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Customer Inquiry / Feature Request Form */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-base">Request a Tariff, Provider, or Feature</CardTitle>
                <CardDescription>
                  Share household feedback, solar net-metering requests, or regional utility needs.
                  Saved locally on this device with one-click copy/export.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleSubmitInquiry} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="inq-name">Your Name *</Label>
                      <Input
                        id="inq-name"
                        value={inqName}
                        onChange={(e) => setInqName(e.target.value)}
                        placeholder="e.g., Nimal Perera"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="inq-contact">Email or WhatsApp (optional)</Label>
                      <Input
                        id="inq-contact"
                        value={inqContact}
                        onChange={(e) => setInqContact(e.target.value)}
                        placeholder="e.g., nimal@example.com"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="inq-property">Household Type</Label>
                      <SelectNative
                        id="inq-property"
                        value={inqProperty}
                        onChange={(e) => setInqProperty(e.target.value)}
                      >
                        <option value="Family Home (3–5 occupants)">Family Home (3–5 occupants)</option>
                        <option value="Apartment / Condominium">Apartment / Condominium</option>
                        <option value="Boarding / Annex / Multi-Meter">Boarding / Annex / Multi-Meter</option>
                        <option value="Solar Rooftop + Grid Home">Solar Rooftop + Grid Home</option>
                      </SelectNative>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="inq-topic">Inquiry Topic</Label>
                      <SelectNative
                        id="inq-topic"
                        value={inqTopic}
                        onChange={(e) => setInqTopic(e.target.value)}
                      >
                        <option value="Early Feedback / General Inquiry">Early Feedback / General Inquiry</option>
                        <option value="Add New Country or Provider Tariff">Add New Country or Provider Tariff</option>
                        <option value="OCR Bill Format Support Request">OCR Bill Format Support Request</option>
                        <option value="Household Consultation / Help">Household Consultation / Help</option>
                      </SelectNative>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="inq-message">Message or Utility Question *</Label>
                    <Textarea
                      id="inq-message"
                      rows={3}
                      value={inqMessage}
                      onChange={(e) => setInqMessage(e.target.value)}
                      placeholder="Describe your utility setup, bill format, or feature suggestion..."
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <WifiOff className="h-3.5 w-3.5 shrink-0" />
                      Works offline · stored privately in browser storage
                    </span>
                    <Button type="submit">
                      <Send className="h-4 w-4" />
                      Submit Inquiry
                    </Button>
                  </div>
                </form>

                {submittedInquiries.length > 0 && (
                  <div className="border-t pt-3 space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground">
                      Saved Local Inquiries ({submittedInquiries.length})
                    </p>
                    <div className="rounded-xl border bg-muted/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold truncate">
                          {submittedInquiries[0].name} · {submittedInquiries[0].topic}
                        </p>
                        <p className="text-muted-foreground truncate">
                          {submittedInquiries[0].message}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopyLatestInquiry(submittedInquiries[0])}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Summary
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Interactive FAQ Accordion */}
        <section id="faq" className="border-t bg-muted/20">
          <div className="max-w-4xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-6">
            <div className="text-center space-y-2">
              <Badge variant="outline">
                <HelpCircle className="h-3.5 w-3.5" /> Frequently Asked Questions
              </Badge>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Clear answers about tariffs, privacy & offline usage
              </h2>
            </div>

            <div className="space-y-2.5">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <Card key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full p-4 text-left flex items-center justify-between gap-3 min-h-[56px]"
                    >
                      <span className="text-sm sm:text-base font-semibold">{item.q}</span>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                          isOpen && "rotate-180"
                        )}
                      />
                    </button>
                    {isOpen && (
                      <CardContent className="pt-0 pb-4 px-4 text-xs sm:text-sm text-muted-foreground leading-relaxed border-t">
                        <p className="pt-3">{item.a}</p>
                      </CardContent>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final Call to Action Banner */}
        <section className="max-w-7xl mx-auto px-3 sm:px-6 py-10 sm:py-14">
          <Card className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white border-0 shadow-lg">
            <CardContent className="p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  Ready to take control of your monthly utility bills?
                </h2>
                <p className="text-sm sm:text-base text-emerald-50">
                  Set up your real Sri Lankan (or custom) household in under a minute, or explore the
                  full interactive dashboard in Demo Mode right now.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 w-full md:w-auto">
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  onClick={() => navigate(hasExistingHousehold ? "/" : "/onboarding")}
                  className="bg-white text-emerald-900 hover:bg-emerald-50 flex-1 sm:flex-initial"
                >
                  {hasExistingHousehold ? "Open Dashboard" : "Start Free Setup"}
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={demoLoading}
                  onClick={handleLaunchDemo}
                  className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white flex-1 sm:flex-initial"
                >
                  <PlayCircle className="h-4 w-4" />
                  Live Demo
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t bg-card/50">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <span>
              <strong className="text-foreground">UtilitySense</strong> — Smart Home Utility Manager ·
              Track. Understand. Control. Save.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/pricing" className="hover:text-foreground font-medium text-emerald-700 dark:text-emerald-300">
              Plans &amp; Pro
            </Link>
            <Link to="/onboarding" className="hover:text-foreground">
              Setup Wizard
            </Link>
            <button
              type="button"
              onClick={() => navigate(hasExistingHousehold ? "/tariffs" : "/onboarding")}
              className="hover:text-foreground"
            >
              Tariff Schedules
            </button>
            <button
              type="button"
              onClick={() => navigate(hasExistingHousehold ? "/help" : "/onboarding")}
              className="hover:text-foreground"
            >
              Methodology
            </button>
            <span className="inline-flex items-center gap-1">
              <Scale className="h-3.5 w-3.5" /> PUCSL & NWSDB Verified
            </span>
          </div>
        </div>
      </footer>

      <ToastViewport />
    </div>
  );
}
