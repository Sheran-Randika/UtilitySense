"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Zap,
  Droplets,
  ScanLine,
  Cpu,
  ShieldCheck,
  Sliders,
  AlertCircle,
  Scale,
  ArrowRight,
  Sun,
  Moon,
  CheckCircle2,
  ChevronDown,
  MessageSquarePlus,
  Send,
  Copy,
  BarChart3,
  Languages,
  HelpCircle,
  LayoutDashboard,
  LogIn,
} from "lucide-react";
import { DEFAULT_TARIFF_VERSIONS } from "@/config/tariffs";
import { BrandLogo } from "@/components/BrandLogo";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { calculateWaterBill } from "@/engines/waterTariff";
import { parseBillText } from "@/services/billOcrParser";
import { saveInquiryToBackend } from "@/services/backendSync";
import { useAppStore } from "@/store/useAppStore";
import { formatCurrency } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { SITE_AUTHOR } from "@/lib/site";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/controls";
import { ToastViewport, notify } from "@/components/shared/CommonUI";

/** Product screenshots live in public/images/landing (regenerate with scripts/capture-landing-screenshots.mjs). */
function ThemedScreenshot({
  name,
  alt,
  width,
  height,
  priority,
  hasDark,
}: {
  name: string;
  alt: string;
  width: number;
  height: number;
  priority?: boolean;
  hasDark?: boolean;
}) {
  const common = {
    width,
    height,
    loading: priority ? ("eager" as const) : ("lazy" as const),
    decoding: "async" as const,
    className: "block h-auto w-full",
  };
  if (!hasDark) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/images/landing/${name}.jpg`} alt={alt} {...common} />;
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/images/landing/${name}.jpg`}
        alt={alt}
        {...common}
        className={cn(common.className, "dark:hidden")}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/images/landing/${name}-dark.jpg`}
        alt={alt}
        {...common}
        className={cn(common.className, "hidden dark:block")}
      />
    </>
  );
}

function PhoneFrame({
  name,
  alt,
  className,
  priority,
}: {
  name: string;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <figure
      className={cn(
        "rounded-[2rem] border-[5px] border-zinc-900 bg-zinc-900 shadow-2xl shadow-zinc-900/25 ring-1 ring-black/5 overflow-hidden dark:border-zinc-700 dark:shadow-black/50",
        className,
      )}
    >
      <div className="overflow-hidden rounded-[1.6rem] bg-background">
        <ThemedScreenshot
          name={name}
          alt={alt}
          width={780}
          height={1688}
          priority={priority}
          hasDark
        />
      </div>
    </figure>
  );
}

function BrowserFrame({
  name,
  alt,
  className,
  priority,
}: {
  name: string;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <figure
      className={cn(
        "overflow-hidden rounded-xl border bg-card shadow-2xl shadow-zinc-900/15 dark:shadow-black/50",
        className,
      )}
    >
      <div
        className="flex items-center gap-1.5 border-b bg-muted/60 px-3 py-2"
        aria-hidden="true"
      >
        <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
        <span className="ml-3 h-4 flex-1 max-w-[220px] rounded bg-background/80" />
      </div>
      <ThemedScreenshot
        name={name}
        alt={alt}
        width={2160}
        height={1350}
        priority={priority}
        hasDark
      />
    </figure>
  );
}

interface SavedInquiry {
  id: string;
  name: string;
  contact: string;
  propertyType: string;
  topic: string;
  message: string;
  createdAt: string;
}

const POLL_OPTIONS = [
  {
    id: "ac_cooling",
    title: "Air conditioners & cooling bills",
    hint: "Model AC inverter duty cycles, runtime schedules, and room consumption.",
    recommendedPath: "/simulator",
  },
  {
    id: "slab_cliff",
    title: "Sudden CEB / LECO tariff slab jumps",
    hint: "Watch 60 kWh and 180 kWh cliffs in real time before your cycle closes.",
    recommendedPath: "/tariffs",
  },
  {
    id: "water_leak",
    title: "Unexplained water spikes or hidden leaks",
    hint: "Run the guided zero-use meter difference test and bucket flow calibration.",
    recommendedPath: "/leak-detection",
  },
  {
    id: "bill_tracking",
    title: "Tracking receipts, arrears & due dates",
    hint: "Scan paper or SMS bills locally with on-device OCR and track partial payments.",
    recommendedPath: "/payments",
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "How are CEB, LECO, and NWSDB bills calculated?",
    a: "UtilitySense is independent and is not affiliated with or endorsed by CEB, LECO, NWSDB or PUCSL. It uses the PUCSL Domestic D-1 schedules (Jan 2025 through May/Jul/Nov 2026 decisions, prorated with floor(limit × days / 30)), Domestic ToU, LECO Pre-paid, and NWSDB Gazette 2398/19 & 2343/28 water tiers, checked against the published decisions and gazettes, with optional 2.5% SSCL and 18% VAT. Always compare with your official bill.",
  },
  {
    q: "Are my bill photos or household account numbers uploaded anywhere?",
    a: "Bill scanning runs on your own device, so photos can stay local. If you choose to attach a photo, it is stored privately in your account. Your household profile, bills, appliances and meter readings are kept on your device and backed up securely to your signed-in account.",
  },
  {
    q: "Does UtilitySense work without an internet connection?",
    a: "Not fully yet. Your records are saved on your device and backed up to your account when you are online, and pasted e-bill text is read inside your browser. The app itself needs a connection to open, and photo scanning downloads a recognition pack (about 10 MB) the first time. A full offline mode is planned.",
  },
  {
    q: "Can I manage multiple houses, annexes, or rental units?",
    a: "Yes. You can switch between multiple households, maintain separate CEB/LECO/NWSDB utility accounts, customize tariff rates in the UI, and export full JSON or printable PDF reports anytime.",
  },
];

export function LandingPage() {
  const router = useRouter();
  const { theme, setTheme, authSession } = useAppStore();
  // This page is server-rendered for search engines. Values that only exist in the browser
  // (saved session, theme, local storage) are applied after mount so the server HTML and the
  // first client render match.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const isSignedIn = mounted && Boolean(authSession);
  const shownTheme = mounted ? theme : "light";

  // Interactive Tariff Estimator state (starts clean at zero with live calculation)
  const [calcTab, setCalcTab] = React.useState<"electricity" | "water">(
    "electricity",
  );
  const [elecUnits, setElecUnits] = React.useState(0);
  const [elecDays, setElecDays] = React.useState(30);
  const [elecPlanId, setElecPlanId] = React.useState<
    "plan_ceb_domestic" | "plan_leco_domestic"
  >("plan_ceb_domestic");
  const [includeSscl, setIncludeSscl] = React.useState(true);

  const [waterM3, setWaterM3] = React.useState(0);
  const [waterDays, setWaterDays] = React.useState(30);
  const [includeVat, setIncludeVat] = React.useState(true);

  // Interactive OCR / E-Bill parser sandbox state
  const [ocrText, setOcrText] = React.useState("");

  // Customer Priority Poll state
  const [selectedPoll, setSelectedPoll] = React.useState<string | null>(null);

  // Customer Inquiry / Feedback Form state
  const [inqName, setInqName] = React.useState("");
  const [inqContact, setInqContact] = React.useState("");
  const [inqProperty, setInqProperty] = React.useState(
    "Family Home (3–5 occupants)",
  );
  const [inqTopic, setInqTopic] = React.useState(
    "Early Feedback / General Inquiry",
  );
  const [inqMessage, setInqMessage] = React.useState("");
  const [submittedInquiries, setSubmittedInquiries] = React.useState<
    SavedInquiry[]
  >([]);

  React.useEffect(() => {
    try {
      setSelectedPoll(localStorage.getItem("utilitysense_landing_poll"));
      const raw = localStorage.getItem("utilitysense_landing_inquiries");
      if (raw) setSubmittedInquiries(JSON.parse(raw) as SavedInquiry[]);
    } catch {
      // Storage unavailable (private mode): keep the defaults.
    }
  }, []);

  // FAQ state
  const [openFaq, setOpenFaq] = React.useState<number | null>(0);

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  // Real-time interactive electricity tariff calculation
  const elecEstimate = React.useMemo(
    () =>
      calculateElectricityBill({
        units: Math.max(0, elecUnits),
        billingDays: Math.max(1, elecDays),
        versions: DEFAULT_TARIFF_VERSIONS,
        tariffPlanId: elecPlanId,
        includeTaxes: includeSscl,
      }),
    [elecUnits, elecDays, elecPlanId, includeSscl],
  );

  const elecReducedEstimate = React.useMemo(
    () =>
      calculateElectricityBill({
        units: Math.max(0, Math.round(elecUnits * 0.9)),
        billingDays: Math.max(1, elecDays),
        versions: DEFAULT_TARIFF_VERSIONS,
        tariffPlanId: elecPlanId,
        includeTaxes: includeSscl,
      }),
    [elecUnits, elecDays, elecPlanId, includeSscl],
  );

  // Real-time interactive water tariff calculation
  const waterEstimate = React.useMemo(
    () =>
      calculateWaterBill({
        unitsM3: Math.max(0, waterM3),
        billingDays: Math.max(1, waterDays),
        versions: DEFAULT_TARIFF_VERSIONS,
        tariffPlanId: "plan_nwsdb_domestic",
        includeVat,
      }),
    [waterM3, waterDays, includeVat],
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
    notify(
      "Preference saved",
      "Tailored UtilitySense insight highlighted below.",
    );
  };

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inqName.trim() || !inqMessage.trim()) {
      notify(
        "Missing required details",
        "Please provide your name and message before submitting.",
        "error",
      );
      return;
    }

    const nextItem: SavedInquiry = {
      id: `inq_${Date.now()}`,
      name: inqName.trim(),
      contact: inqContact.trim(),
      propertyType: inqProperty,
      topic: inqTopic,
      message: inqMessage.trim(),
      createdAt: new Date().toISOString(),
    };

    const updated = [nextItem, ...submittedInquiries].slice(0, 10);
    setSubmittedInquiries(updated);
    try {
      localStorage.setItem(
        "utilitysense_landing_inquiries",
        JSON.stringify(updated),
      );
    } catch {
      // Ignore storage quota errors
    }

    setInqName("");
    setInqContact("");
    setInqMessage("");
    const syncRes = await saveInquiryToBackend(nextItem);
    notify(
      "Inquiry Saved",
      syncRes.emailSent
        ? "Thank you! Your inquiry was saved and emailed to the UtilitySense support team."
        : "Thank you! Your feedback has been saved.",
    );
  };

  const handleCopyLatestInquiry = async (inq: SavedInquiry) => {
    const summary = `UtilitySense Customer Inquiry\nName: ${inq.name}\nContact: ${inq.contact || "Not provided"}\nProperty: ${inq.propertyType}\nTopic: ${inq.topic}\nMessage: ${inq.message}\nDate: ${inq.createdAt}`;
    try {
      await navigator.clipboard.writeText(summary);
      notify("Copied to clipboard", "Inquiry details copied cleanly.");
    } catch {
      notify(
        "Clipboard unavailable",
        "Select and copy the inquiry text directly.",
        "info",
      );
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
          <Link
            href="/"
            aria-label="UtilitySense Home"
            className="flex items-center gap-2 min-w-0 shrink-0"
          >
            <BrandLogo variant="full" className="h-8 sm:h-9" />
          </Link>

          <nav
            aria-label="Landing page sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => scrollToSection("calculator")}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Bill Estimator
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("scanner-sandbox")}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Bill OCR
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
              href="/pricing"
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
              aria-label={
                shownTheme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              className="h-9 w-9 sm:h-10 sm:w-10"
            >
              {shownTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            {isSignedIn ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/login")}
                  className="min-h-[38px] sm:min-h-[40px] px-2 sm:px-3 text-xs sm:text-sm"
                >
                  <span>Account</span>
                </Button>
                <Button
                  size="sm"
                  className="min-h-[38px] sm:min-h-[40px] px-2 sm:px-3 text-xs sm:text-sm"
                  onClick={() => router.push("/dashboard")}
                >
                  <LayoutDashboard className="h-4 w-4 hidden sm:inline" />
                  <span className="sm:hidden">App</span>
                  <span className="hidden sm:inline">Dashboard</span>
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/login")}
                  className="min-h-[38px] sm:min-h-[40px] px-2 sm:px-3 text-xs sm:text-sm"
                >
                  <LogIn className="h-3.5 w-3.5 shrink-0 hidden sm:inline" />
                  <span>Login</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => router.push("/login?tab=register")}
                  className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 text-xs sm:text-sm"
                >
                  <span className="sm:hidden">Start</span>
                  <span className="hidden sm:inline">Get Started</span>
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 hidden sm:inline" />
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b bg-gradient-to-b from-emerald-500/[0.07] via-background to-background">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-40 right-[-10%] h-[520px] w-[520px] rounded-full bg-gradient-to-br from-amber-400/20 via-emerald-400/10 to-sky-400/20 blur-3xl"
          />
          <div className="relative max-w-7xl mx-auto px-3 sm:px-6 pt-10 pb-12 ">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
              <div className="lg:col-span-5 space-y-6 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success" className="px-3 py-1 text-xs">
                    <Sparkles className="h-3.5 w-3.5" />
                    Electricity & water investigation
                  </Badge>
                  <Badge variant="outline" className="px-3 py-1 text-xs">
                    Built for CEB · LECO · NWSDB
                  </Badge>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12]">
                  Know where every{" "}
                  <span className="text-amber-600 dark:text-amber-400">
                    kWh
                  </span>{" "}
                  and{" "}
                  <span className="text-sky-600 dark:text-sky-400">litre</span>{" "}
                  goes before your bill arrives.
                </h1>

                <p className="text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed">
                  UtilitySense checks your meter against your appliances and
                  water use for the same days, shows which appliance, room and
                  time of day used the most, and explains why a bill went up:
                  real usage, a longer billing period, or a tariff change.
                </p>

                <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                  <Button
                    type="button"
                    size="lg"
                    onClick={() =>
                      router.push(
                        isSignedIn ? "/dashboard" : "/login?tab=register",
                      )
                    }
                    className="w-full sm:w-auto"
                  >
                    {isSignedIn ? "Open My Dashboard" : "Create Free Account"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    onClick={() => router.push("/login")}
                    className="w-full sm:w-auto"
                  >
                    <LogIn className="h-4 w-4 text-emerald-600" />
                    <span>{isSignedIn ? "My Account" : "Sign In"}</span>
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="ghost"
                    onClick={() => scrollToSection("tour")}
                    className="w-full sm:w-auto"
                  >
                    See how it works ↓
                  </Button>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-1 text-sm">
                  {[
                    "Actual vs estimated for every bill",
                    "Appliance, room & time-of-day ranking",
                    "Each figure marked measured or estimated",
                    "Tariffs checked against PUCSL & NWSDB",
                  ].map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-muted-foreground">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Right column: real product screens */}
              <div className="lg:col-span-7 min-w-0">
                <div className="relative mx-auto max-w-[680px] lg:max-w-none">
                  <BrowserFrame
                    name="desktop-dashboard"
                    alt="UtilitySense dashboard on a computer, showing this period's electricity and water use and how much of the last bill the inventory explains"
                    className="hidden sm:block sm:ml-16 lg:ml-20"
                    priority
                  />
                  <PhoneFrame
                    name="mobile-investigate"
                    alt="Bill investigation on a phone: 212 kWh actual, 197.7 kWh explained by the inventory, 14.3 kWh unexplained, 93% accounted for"
                    className="mx-auto w-[240px] sm:absolute sm:-bottom-10 sm:left-0 sm:w-[190px] lg:w-[210px]"
                    priority
                  />
                  <div className="hidden sm:flex absolute -top-4 right-4 lg:right-8 items-center gap-2 rounded-full border bg-card/95 px-3 py-1.5 text-xs font-medium shadow-md backdrop-blur">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Sample home: 93% of the last bill explained
                  </div>
                </div>
                <p className="mt-4 sm:mt-16 text-center sm:text-right text-[11px] text-muted-foreground">
                  Real screens from the app, using a sample household.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Product tour with real screens */}
        <section id="tour" className="border-b bg-muted/20">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-20 space-y-16 sm:space-y-24">
            <div className="max-w-2xl space-y-2">
              <Badge variant="default">How it works</Badge>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Answers, not just numbers
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                Add your appliances and water use once. Each new meter reading
                or bill is then checked against them for exactly the same
                billing days.
              </p>
            </div>

            {[
              {
                tone: "electricity" as const,
                kicker: "Bill investigation",
                title: "Why did my bill go up?",
                points: [
                  "Actual units from your meter beside what your appliances explain, with the unexplained gap shown plainly.",
                  "Separates real usage changes from a longer billing period, a tariff revision, taxes and arrears.",
                  "Every reason is labelled confirmed, estimated or possible, and nothing is invented to fill the gap.",
                ],
                images: [
                  {
                    name: "mobile-investigate",
                    alt: "Investigation summary: actual, explained and unexplained kWh for the latest bill",
                  },
                  {
                    name: "mobile-root-cause",
                    alt: "What changed since the previous bill: billing days, air conditioner use and a new kettle, each with an evidence label",
                  },
                ],
              },
              {
                tone: "electricity" as const,
                kicker: "Appliances & time of day",
                title: "Which appliance, room and hour?",
                points: [
                  "Rank appliances by kWh, cost or standby, and filter by room, category or calculation method.",
                  "See whether morning, afternoon, evening or night uses the most, including the CEB/LECO evening peak.",
                  "Schedules handle weekdays, weekends, seasons and temporary changes, and logged days replace the estimate.",
                ],
                images: [
                  {
                    name: "mobile-ranking",
                    alt: "Appliance ranking bar chart led by the inverter air conditioner and refrigerator",
                  },
                  {
                    name: "mobile-time-of-day",
                    alt: "Electricity by time of day, with night and evening the busiest periods",
                  },
                ],
              },
              {
                tone: "water" as const,
                kicker: "Water",
                title: "Water use without double counting",
                points: [
                  "Showers, toilets, laundry and garden by person, room and fixture, in litres and m³.",
                  "Filling the overhead tank is treated as supply, so its water is not counted twice.",
                  "A bucket-and-timer flow test and a guided leak check that rules out normal uses first.",
                ],
                images: [
                  {
                    name: "mobile-water",
                    alt: "Water overview with the forecast volume and litres per person per day",
                  },
                  {
                    name: "mobile-rooms",
                    alt: "Rooms page with electricity and water shares for each room",
                  },
                ],
              },
            ].map((row, i) => (
              <div
                key={row.title}
                className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center"
              >
                <div
                  className={cn(
                    "space-y-4 min-w-0",
                    i % 2 === 1 && "lg:order-2",
                  )}
                >
                  <Badge variant={row.tone}>{row.kicker}</Badge>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                    {row.title}
                  </h3>
                  <ul className="space-y-3">
                    {row.points.map((p) => (
                      <li
                        key={p}
                        className="flex items-start gap-3 text-sm sm:text-base"
                      >
                        <CheckCircle2
                          className={cn(
                            "h-5 w-5 mt-0.5 shrink-0",
                            row.tone === "water"
                              ? "text-sky-600 dark:text-sky-400"
                              : "text-amber-600 dark:text-amber-400",
                          )}
                        />
                        <span className="text-muted-foreground leading-relaxed">
                          {p}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div
                  className={cn(
                    "relative flex items-start justify-center gap-4 sm:gap-6",
                    i % 2 === 1 && "lg:order-1",
                  )}
                >
                  <div
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-x-6 top-10 bottom-6 rounded-[2.5rem] blur-2xl",
                      row.tone === "water"
                        ? "bg-sky-400/15"
                        : "bg-amber-400/15",
                    )}
                  />
                  {row.images.map((img, j) => (
                    <PhoneFrame
                      key={img.name}
                      name={img.name}
                      alt={img.alt}
                      className={cn(
                        "relative w-[46%] max-w-[230px]",
                        j === 1 && "mt-10 sm:mt-14",
                      )}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Customer Tool #1: Live Utility Bill & Tariff Slab Calculator */}
        <section
          id="calculator"
          className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-6"
        >
          <div className="max-w-2xl space-y-2">
            <Badge variant="electricity">Interactive Utility Sandbox</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Calculate your CEB, LECO, or NWSDB bill in real time
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Drag the sliders to test day-prorated billing cycles and spot
              tariff cliff jumps before they hit your wallet. Powered by
              UtilitySense&apos;s verified engine.
            </p>
          </div>

          <Tabs
            value={calcTab}
            onValueChange={(v) => setCalcTab(v as "electricity" | "water")}
          >
            <TabsList>
              <TabsTrigger value="electricity">
                <Zap className="h-4 w-4 mr-1.5 text-amber-500" /> Electricity
                (CEB / LECO)
              </TabsTrigger>
              <TabsTrigger value="water">
                <Droplets className="h-4 w-4 mr-1.5 text-sky-500" /> Water
                (NWSDB)
              </TabsTrigger>
            </TabsList>

            <TabsContent value="electricity">
              <Card>
                <CardContent className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 space-y-5 min-w-0">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="landing-elec-kwh">
                          Monthly Electricity Usage (kWh)
                        </Label>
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
                                : "hover:bg-muted",
                            )}
                          >
                            {preset} kWh
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="landing-elec-provider">
                          Utility Provider
                        </Label>
                        <SelectNative
                          id="landing-elec-provider"
                          value={elecPlanId}
                          onChange={(e) =>
                            setElecPlanId(
                              e.target.value as
                                | "plan_ceb_domestic"
                                | "plan_leco_domestic",
                            )
                          }
                        >
                          <option value="plan_ceb_domestic">
                            CEB Domestic (PUCSL D-1)
                          </option>
                          <option value="plan_leco_domestic">
                            LECO Domestic (PUCSL D-1)
                          </option>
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
                          onChange={(e) =>
                            setElecDays(
                              Math.max(
                                15,
                                Math.min(45, Number(e.target.value) || 30),
                              ),
                            )
                          }
                        />
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer">
                      <div>
                        <p className="text-sm font-medium">
                          Include Retail 2.5% SSCL
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Toggle off to match PUCSL&apos;s pre-tax calculator or
                          on for CEB/LECO retail bills.
                        </p>
                      </div>
                      <Switch
                        checked={includeSscl}
                        onCheckedChange={setIncludeSscl}
                      />
                    </label>

                    {elecUnits > 180 && (
                      <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs space-y-1">
                        <p className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          Above 180 kWh Cliff Detected
                        </p>
                        <p className="text-amber-800 dark:text-amber-300">
                          Under PUCSL domestic rules, crossing 180 kWh re-rates
                          ALL initial 180 units flat at Rs. 32.50/kWh + Rs.
                          2,500 fixed. Trimming consumption by 10% lowers this
                          bill by{" "}
                          <strong>
                            {formatCurrency(
                              elecEstimate.totalBill -
                                elecReducedEstimate.totalBill,
                              "LKR",
                            )}
                          </strong>
                          !
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-6 rounded-2xl border bg-muted/20 p-4 sm:p-5 space-y-4 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Estimated Total Electricity Bill
                        </p>
                        <p className="text-3xl font-bold tabular-nums">
                          {formatCurrency(elecEstimate.totalBill, "LKR")}
                        </p>
                      </div>
                      <Badge variant="electricity">
                        {elecEstimate.selectedBandName}
                      </Badge>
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
                          <span className="truncate font-medium">
                            {b.label}
                          </span>
                          <span className="text-muted-foreground shrink-0 tabular-nums">
                            {b.unitsInBlock.toFixed(0)} × Rs.{" "}
                            {b.ratePerUnit.toFixed(2)} ={" "}
                            <strong className="text-foreground">
                              {formatCurrency(b.charge, "LKR")}
                            </strong>
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs">
                      <span className="text-muted-foreground">
                        Avg rate:{" "}
                        <strong>
                          Rs. {elecEstimate.effectiveRatePerKwh.toFixed(2)}/kWh
                        </strong>{" "}
                        · Next 1 kWh:{" "}
                        <strong>
                          Rs. {elecEstimate.marginalRatePerKwh.toFixed(2)}
                        </strong>
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          router.push(isSignedIn ? "/simulator" : "/login")
                        }
                      >
                        Track & Optimize This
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
                        <Label htmlFor="landing-water-m3">
                          Monthly Water Usage (Cubic Metres m³)
                        </Label>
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
                          { label: "5 m³", val: 5 },
                          { label: "10 m³", val: 10 },
                          { label: "15 m³", val: 15 },
                          { label: "20 m³", val: 20 },
                          { label: "25 m³", val: 25 },
                          { label: "35 m³", val: 35 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setWaterM3(preset.val)}
                            className={cn(
                              "px-2.5 py-1 rounded-lg border text-xs font-medium min-h-[34px] transition-colors",
                              waterM3 === preset.val
                                ? "bg-sky-500 text-white border-sky-500"
                                : "hover:bg-muted",
                            )}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="landing-water-days">
                        Billing Days (Proportional Proration)
                      </Label>
                      <Input
                        id="landing-water-days"
                        type="number"
                        min={15}
                        max={45}
                        value={waterDays}
                        onChange={(e) =>
                          setWaterDays(
                            Math.max(
                              15,
                              Math.min(45, Number(e.target.value) || 30),
                            ),
                          )
                        }
                      />
                    </div>

                    <label className="flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer">
                      <div>
                        <p className="text-sm font-medium">
                          Include 18% VAT (SSCL-Exempt)
                        </p>
                        <p className="text-xs text-muted-foreground">
                          NWSDB domestic water supply is exempt from SSCL and
                          charges 18% VAT on usage + service.
                        </p>
                      </div>
                      <Switch
                        checked={includeVat}
                        onCheckedChange={setIncludeVat}
                      />
                    </label>
                  </div>

                  <div className="lg:col-span-6 rounded-2xl border bg-muted/20 p-4 sm:p-5 space-y-4 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Estimated Total Water Bill (Gazette 2398/19)
                        </p>
                        <p className="text-3xl font-bold tabular-nums">
                          {formatCurrency(waterEstimate.totalBill, "LKR")}
                        </p>
                      </div>
                      <Badge variant="water">
                        {waterEstimate.tariffVersionLabel}
                      </Badge>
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
                          <span className="truncate font-medium">
                            {b.label}
                          </span>
                          <span className="text-muted-foreground shrink-0 tabular-nums">
                            {b.unitsInBlock.toFixed(1)} m³ × Rs.{" "}
                            {b.ratePerUnit.toFixed(0)} ={" "}
                            <strong className="text-foreground">
                              {formatCurrency(b.charge, "LKR")}
                            </strong>
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs">
                      <span className="text-muted-foreground">
                        Avg:{" "}
                        <strong>
                          Rs. {waterEstimate.effectiveRatePerM3.toFixed(2)}/m³
                        </strong>{" "}
                        (
                        <strong>
                          Rs.{" "}
                          {(waterEstimate.effectiveRatePerM3 / 1000).toFixed(3)}
                          /L
                        </strong>
                        )
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          router.push(isSignedIn ? "/leak-detection" : "/login")
                        }
                      >
                        Check Household Water
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </section>

        {/* Interactive Customer Tool #2: Live Bill Scanner / E-Bill Parser Sandbox */}
        <section id="scanner-sandbox" className="border-y bg-muted/25">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <Badge variant="success">
                  <ScanLine className="h-3.5 w-3.5" /> On-Device Bill Scan &
                  Extraction
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  Test our bill scanner extraction right here
                </h2>
                <p className="text-sm sm:text-base text-muted-foreground">
                  Paste your own CEB, LECO, or NWSDB statement or e-bill SMS
                  text below to watch UtilitySense extract readings, units,
                  charges, and taxes with an editable confirmation workflow.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  router.push(
                    isSignedIn ? "/electricity/bills/new?scan=1" : "/login",
                  )
                }
              >
                <ScanLine className="h-4 w-4 text-emerald-600" />
                Open Camera / Photo OCR
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <Card className="lg:col-span-6">
                <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    1. Paste Your Official Bill Text
                  </CardTitle>
                  {ocrText.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setOcrText("")}
                    >
                      Clear
                    </Button>
                  )}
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
                    placeholder="Paste your CEB, LECO, or NWSDB e-bill SMS or statement text here (Account No, Previous/Current Reading, Units, Charges, Total)..."
                    className="font-mono text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    Private by design: bill scanning and text reading run
                    entirely inside your browser.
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
                    Every extracted value stays editable before saving; missing
                    fields stay blank.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  {[
                    {
                      label: "Utility",
                      value: parsedOcrDemo.fields.detectedUtility ?? "-",
                    },
                    {
                      label: "Account No.",
                      value: parsedOcrDemo.fields.accountNumber ?? "-",
                    },
                    {
                      label: "Due Date",
                      value: parsedOcrDemo.fields.dueDate ?? "-",
                    },
                    {
                      label: "Prev Reading",
                      value:
                        parsedOcrDemo.fields.previousReading !== undefined
                          ? String(parsedOcrDemo.fields.previousReading)
                          : "-",
                    },
                    {
                      label: "Curr Reading",
                      value:
                        parsedOcrDemo.fields.currentReading !== undefined
                          ? String(parsedOcrDemo.fields.currentReading)
                          : "-",
                    },
                    {
                      label: "Units Consumed",
                      value:
                        parsedOcrDemo.fields.consumedUnits !== undefined
                          ? String(parsedOcrDemo.fields.consumedUnits)
                          : "-",
                    },
                    {
                      label: "Energy / Usage",
                      value:
                        parsedOcrDemo.fields.energyOrUsageCharge !== undefined
                          ? formatCurrency(
                              parsedOcrDemo.fields.energyOrUsageCharge,
                              "LKR",
                            )
                          : "-",
                    },
                    {
                      label: "Fixed / Service",
                      value:
                        parsedOcrDemo.fields.fixedOrServiceCharge !== undefined
                          ? formatCurrency(
                              parsedOcrDemo.fields.fixedOrServiceCharge,
                              "LKR",
                            )
                          : "-",
                    },
                    {
                      label: "Taxes / Levies",
                      value:
                        parsedOcrDemo.fields.taxesAndLevies !== undefined
                          ? formatCurrency(
                              parsedOcrDemo.fields.taxesAndLevies,
                              "LKR",
                            )
                          : "-",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border bg-background p-2.5"
                    >
                      <p className="text-[11px] text-muted-foreground">
                        {item.label}
                      </p>
                      <p className="font-semibold tabular-nums mt-0.5 truncate">
                        {item.value}
                      </p>
                    </div>
                  ))}
                  <div className="col-span-2 sm:col-span-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 flex items-center justify-between">
                    <span className="text-xs font-medium">
                      Detected Total Payable
                    </span>
                    <span className="text-base font-bold tabular-nums">
                      {parsedOcrDemo.fields.totalPayable !== undefined
                        ? formatCurrency(
                            parsedOcrDemo.fields.totalPayable,
                            "LKR",
                          )
                        : "-"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Core Platform Capabilities Bento Grid */}
        <section
          id="features"
          className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-8"
        >
          <div className="max-w-2xl space-y-2">
            <Badge variant="default">Complete Utility Suite</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Built to explain bills, not just store numbers
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Every module shares validated tariff and consumption math so
              recommendations add up cleanly.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                icon: ScanLine,
                tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300",
                title: "Local OCR Bill & Meter Capture",
                desc: "Photograph paper bills or meter dials, read the figures on your device, review them, and attach receipts up to 5 MB.",
              },
              {
                icon: Cpu,
                tone: "text-amber-600 bg-amber-100 dark:bg-amber-950/70 dark:text-amber-300",
                title: "Appliance & Room Profiler",
                desc: "28 appliance presets with duty cycles, per-cycle loads, annual label kWh, separated standby hours, and multi-unit grouping (e.g., 10× 9W LED bulbs).",
              },
              {
                icon: BarChart3,
                tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300",
                title: "Honest Bill Variance Explanations",
                desc: "Separates daily consumption shifts, cycle length differences, tariff slab jumps, and prior arrears-never blaming unexplained units on theft or confirmed leaks.",
              },
              {
                icon: Droplets,
                tone: "text-sky-600 bg-sky-100 dark:bg-sky-950/70 dark:text-sky-300",
                title: "Water Calibration & Leak Assistant",
                desc: "Convert bucket fill seconds to L/min, avoid household-vs-occupant double counting, and run guided zero-use meter checks for hidden leaks.",
              },
              {
                icon: Sliders,
                tone: "text-violet-600 bg-violet-100 dark:bg-violet-950/70 dark:text-violet-300",
                title: "What-If Savings Simulator",
                desc: "Test AC runtime trims, fan/LED swaps, and low-flow fixtures against full PUCSL & NWSDB marginal slab math without touching real records.",
              },
              {
                icon: Languages,
                tone: "text-sky-600 bg-sky-100 dark:bg-sky-950/70 dark:text-sky-300",
                title: "Cloud Backup, Reports & Themes",
                desc: "Light and dark themes, CSV and JSON exports, printable reports, private bill photos and secure backup to your account. Sinhala and Tamil translations are in progress.",
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <Card
                  key={feat.title}
                  className="hover:border-primary/40 transition-colors"
                >
                  <CardContent className="p-5 space-y-3">
                    <div
                      className={cn(
                        "h-10 w-10 rounded-xl flex items-center justify-center",
                        feat.tone,
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-semibold text-base">{feat.title}</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {feat.desc}
                    </p>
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
                From first reading to clear answers
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  step: "01",
                  title: "Set Up Your Home",
                  desc: "Create an account, choose CEB/LECO and NWSDB, and add your rooms, appliances and water uses. Presets and a wattage label guide help.",
                },
                {
                  step: "02",
                  title: "Record Readings & Bills",
                  desc: "Enter meter readings or scan a bill on your device. Measure a tap or plug in a meter to replace guesses with real figures.",
                },
                {
                  step: "03",
                  title: "Investigate & Reduce",
                  desc: "See what the bill is made of and why it changed, then try changes in the what-if simulator and set a target for next month.",
                },
              ].map((s) => (
                <Card key={s.step}>
                  <CardContent className="p-5 space-y-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white text-xs font-bold">
                      {s.step}
                    </span>
                    <h3 className="font-semibold text-base pt-1">{s.title}</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {s.desc}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Customer Engagement & Inquiry Section */}
        <section
          id="contact"
          className="max-w-7xl mx-auto px-3 sm:px-6 py-12 sm:py-16 space-y-6"
        >
          <div className="max-w-2xl space-y-2">
            <Badge variant="default">
              <MessageSquarePlus className="h-3.5 w-3.5" /> Customer
              Interactions & Feedback
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Tell us what utility challenge matters most in your home
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              Select your biggest bill challenge for an instant recommendation,
              or record a custom provider request, tariff question, or feedback
              note locally in your browser.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Interactive Priority Poll */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-base">
                  Quick Utility Focus Selector
                </CardTitle>
                <CardDescription>
                  Tap the area you want to optimize first to unlock a direct
                  tool shortcut.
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
                          : "hover:bg-muted/50",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {opt.title}
                        </span>
                        {chosen && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}

                {activePollItem && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-2 mt-2">
                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      Recommended Next Action
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {activePollItem.hint}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      className="w-full"
                      onClick={() =>
                        router.push(
                          isSignedIn
                            ? activePollItem.recommendedPath
                            : "/login",
                        )
                      }
                    >
                      {isSignedIn
                        ? "Open Recommended Tool"
                        : "Sign In to Open Tool"}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Customer Inquiry / Feature Request Form */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-base">
                  Request a Tariff, Provider, or Feature
                </CardTitle>
                <CardDescription>
                  Share household feedback, solar net-metering requests, or
                  regional utility needs. Saved locally on this device with
                  one-click copy/export.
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
                        placeholder="e.g., Your Full Name"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="inq-contact">
                        Email or WhatsApp (optional)
                      </Label>
                      <Input
                        id="inq-contact"
                        value={inqContact}
                        onChange={(e) => setInqContact(e.target.value)}
                        placeholder="e.g., you@example.com"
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
                        <option value="Family Home (3–5 occupants)">
                          Family Home (3–5 occupants)
                        </option>
                        <option value="Apartment / Condominium">
                          Apartment / Condominium
                        </option>
                        <option value="Boarding / Annex / Multi-Meter">
                          Boarding / Annex / Multi-Meter
                        </option>
                        <option value="Solar Rooftop + Grid Home">
                          Solar Rooftop + Grid Home
                        </option>
                      </SelectNative>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="inq-topic">Inquiry Topic</Label>
                      <SelectNative
                        id="inq-topic"
                        value={inqTopic}
                        onChange={(e) => setInqTopic(e.target.value)}
                      >
                        <option value="Early Feedback / General Inquiry">
                          Early Feedback / General Inquiry
                        </option>
                        <option value="Add New Country or Provider Tariff">
                          Add New Country or Provider Tariff
                        </option>
                        <option value="OCR Bill Format Support Request">
                          OCR Bill Format Support Request
                        </option>
                        <option value="Household Consultation / Help">
                          Household Consultation / Help
                        </option>
                      </SelectNative>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="inq-message">
                      Message or Utility Question *
                    </Label>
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
                      <Send className="h-3.5 w-3.5 shrink-0" />
                      Sent to the UtilitySense team · a copy stays in this browser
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
                          {submittedInquiries[0].name} ·{" "}
                          {submittedInquiries[0].topic}
                        </p>
                        <p className="text-muted-foreground truncate">
                          {submittedInquiries[0].message}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleCopyLatestInquiry(submittedInquiries[0])
                        }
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
                <HelpCircle className="h-3.5 w-3.5" /> Frequently Asked
                Questions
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
                      <span className="text-sm sm:text-base font-semibold">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                          isOpen && "rotate-180",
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
                  Set up your real Sri Lankan (or custom) household in under a
                  minute and track every unit cleanly.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 w-full md:w-auto">
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  onClick={() =>
                    router.push(
                      isSignedIn ? "/dashboard" : "/login?tab=register",
                    )
                  }
                  className="bg-white text-emerald-900 hover:bg-emerald-50 flex-1 sm:flex-initial"
                >
                  {isSignedIn ? "Open Dashboard" : "Create Free Account"}
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  onClick={() => router.push("/login")}
                  className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white flex-1 sm:flex-initial"
                >
                  <LogIn className="h-4 w-4" />
                  {isSignedIn ? "Account" : "Sign In"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          {/* Brand */}
          <div className="space-y-4 sm:col-span-2 lg:col-span-1">
            <Link href="/" className="inline-flex items-center gap-2">
              <BrandLogo variant="mark" className="h-7 w-7" />
              <span className="text-base font-bold tracking-tight">
                UtilitySense
              </span>
            </Link>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
              Smart home utility manager for electricity and water. Track.
              Understand. Control. Save.
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <Zap className="h-3 w-3" /> Electricity
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                <Droplets className="h-3 w-3" /> Water
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3 w-3" /> Saved on your device
              </span>
            </div>
          </div>

          {/* Product */}
          <nav aria-label="Product" className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Product
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <a href="#tour" className="hover:text-foreground transition-colors">
                  Product tour
                </a>
              </li>
              <li>
                <a href="#features" className="hover:text-foreground transition-colors">
                  Features
                </a>
              </li>
              <li>
                <a href="#calculator" className="hover:text-foreground transition-colors">
                  Bill calculator
                </a>
              </li>
              <li>
                <a href="#scanner-sandbox" className="hover:text-foreground transition-colors">
                  Bill scanner
                </a>
              </li>
              <li>
                <Link
                  href="/pricing"
                  className="font-medium text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 transition-colors"
                >
                  Plans &amp; Pro
                </Link>
              </li>
            </ul>
          </nav>

          {/* Resources */}
          <nav aria-label="Resources" className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Resources
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <button
                  type="button"
                  onClick={() => router.push(isSignedIn ? "/tariffs" : "/login")}
                  className="hover:text-foreground transition-colors"
                >
                  Tariff schedules
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => router.push(isSignedIn ? "/help" : "/login")}
                  className="hover:text-foreground transition-colors"
                >
                  Methodology
                </button>
              </li>
              <li>
                <a href="#faq" className="hover:text-foreground transition-colors">
                  FAQ
                </a>
              </li>
              <li>
                <a href="#contact" className="hover:text-foreground transition-colors">
                  Contact us
                </a>
              </li>
            </ul>
          </nav>

          {/* Account */}
          <nav aria-label="Account" className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Account
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {isSignedIn ? (
                <li>
                  <Link href="/dashboard" className="hover:text-foreground transition-colors">
                    Open dashboard
                  </Link>
                </li>
              ) : (
                <>
                  <li>
                    <Link href="/login" className="hover:text-foreground transition-colors">
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/login?tab=register"
                      className="hover:text-foreground transition-colors"
                    >
                      Create free account
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </nav>
        </div>

        <div className="border-t">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col-reverse sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-muted-foreground">
            <p>
              © 2026{" "}
              <a
                href={SITE_AUTHOR.url}
                target="_blank"
                rel="noopener"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {SITE_AUTHOR.name}
              </a>
              . All rights reserved.
            </p>
            <p className="inline-flex items-center gap-1.5">
              <Scale className="h-3.5 w-3.5 shrink-0" />
              Tariffs sourced from PUCSL &amp; NWSDB · Not affiliated with
              either
            </p>
          </div>
        </div>
      </footer>

      <ToastViewport />
    </div>
  );
}
