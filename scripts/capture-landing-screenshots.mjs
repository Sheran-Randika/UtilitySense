/**
 * Regenerates the product screenshots shown on the landing page (public/images/landing/).
 *
 * Usage:
 *   npm run build
 *   npm run start -- -H 127.0.0.1 -p 3100      (in another terminal)
 *   node scripts/capture-landing-screenshots.mjs [baseUrl]
 *
 * The backend API is mocked in the browser, so nothing is written to Neon. A fictional demo
 * household ("Demo Home") is created through onboarding, then enriched with rooms,
 * appliances, water activities, bills and readings before the screens are captured.
 */
import { chromium } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE = process.argv[2] ?? "http://127.0.0.1:3100";
const OUT = path.resolve("public/images/landing");
const DEMO_EMAIL = "demo@example.com";

/** In-memory mock of the /api/* routes shared by every browser context. */
function createMockBackend() {
  const user = {
    id: "usr_demo",
    email: DEMO_EMAIL,
    displayName: "Demo User",
    role: "user",
    planTier: "pro",
    approvalStatus: "approved",
    emailVerified: true,
    createdAt: new Date().toISOString(),
  };
  const state = { bundle: null };
  const install = (context) =>
    context.route("**/api/**", async (route) => {
      const req = route.request();
      const { pathname } = new URL(req.url());
      const json = (body, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(body),
        });
      if (pathname === "/api/health")
        return json({ ok: true, engine: "neon", counts: {} });
      if (pathname === "/api/auth/register" || pathname === "/api/auth/login")
        return json({
          ok: true,
          requiresVerification: false,
          token: `tok_${randomUUID()}`,
          user,
        });
      if (pathname === "/api/auth/me") return json({ ok: true, user });
      if (pathname === "/api/sync/push") {
        state.bundle = req.postDataJSON()?.bundle ?? null;
        return json({
          ok: true,
          syncedAt: new Date().toISOString(),
          counts: { households: 1 },
        });
      }
      if (pathname === "/api/sync/pull")
        return json({
          ok: true,
          bundle: state.bundle,
          updatedAt: new Date().toISOString(),
        });
      if (pathname === "/api/plans") return json({ ok: true, plans: [] });
      return json({ ok: true });
    });
  return { state, install };
}

const ts = "2026-10-01T08:00:00.000Z";
const base = () => ({ id: randomUUID(), createdAt: ts, updatedAt: ts });

function enrichBundle(bundle) {
  const d = bundle.data;
  const hh = d.households[0];
  const householdId = hh.id;
  // Align the running cycle with the bill dates (bills run 13th  13th).
  hh.billingCycleStartDay = 13;
  for (const a of d.utilityAccounts) a.billingCycleStartDay = 13;
  const elecAcct = d.utilityAccounts.find(
    (a) => a.utilityType === "electricity",
  );
  const waterAcct = d.utilityAccounts.find((a) => a.utilityType === "water");
  const elecMeter = d.meters.find((m) => m.utilityType === "electricity");
  const waterMeter = d.meters.find((m) => m.utilityType === "water");

  const room = (name, category) => ({ ...base(), householdId, name, category });
  const living = room("Living room", "living_room");
  const master = room("Master bedroom", "bedroom");
  const kids = room("Kids' bedroom", "bedroom");
  const kitchen = room("Kitchen", "kitchen");
  const bath = room("Bathroom", "bathroom");
  const garden = room("Garden", "garden");
  d.rooms = [living, master, kids, kitchen, bath, garden];

  const sched = (s) => ({
    operatingDaysPerWeek: 7,
    dutyCycle: 1,
    standbyMode: "none",
    ...s,
  });
  const appliance = (a) => ({
    ...base(),
    householdId,
    quantity: 1,
    standbyWatts: 0,
    condition: "good",
    isActive: true,
    wattageSource: "nameplate_label",
    effectiveFrom: "2026-01-01",
    calculationMode: "rated_hours",
    ...a,
  });
  d.appliances = [
    appliance({
      name: "Inverter air conditioner",
      category: "air_conditioner",
      roomId: master.id,
      calculationMode: "rated_duty_cycle",
      ratedWatts: 1000,
      standbyWatts: 2,
      schedule: sched({
        dailyOperatingHours: 3.5,
        dutyCycle: 0.5,
        standbyMode: "off_hours_only",
        timeOfDayHours: { night: 3.5 },
        temporaryChanges: [
          {
            id: randomUUID(),
            label: "Hot spell – longer AC nights",
            startDate: "2026-11-13",
            endDate: "2026-12-31",
            dailyHours: 5,
          },
        ],
      }),
    }),
    appliance({
      name: "Refrigerator",
      category: "refrigerator",
      roomId: kitchen.id,
      calculationMode: "rated_duty_cycle",
      ratedWatts: 150,
      schedule: sched({ dailyOperatingHours: 24, dutyCycle: 0.3 }),
    }),
    appliance({
      name: "Ceiling fans",
      category: "ceiling_fan",
      roomId: living.id,
      quantity: 2,
      ratedWatts: 60,
      schedule: sched({
        dailyOperatingHours: 5,
        timeOfDayHours: { afternoon: 3, evening: 2 },
      }),
    }),
    appliance({
      name: "Television",
      category: "television",
      roomId: living.id,
      ratedWatts: 100,
      standbyWatts: 1,
      schedule: sched({
        dailyOperatingHours: 4,
        standbyMode: "off_hours_only",
        timeOfDayHours: { evening: 4 },
      }),
    }),
    appliance({
      name: "Rice cooker",
      category: "rice_cooker",
      roomId: kitchen.id,
      ratedWatts: 700,
      schedule: sched({
        dailyOperatingHours: 0.5,
        timeOfDayHours: { morning: 0.25, evening: 0.25 },
      }),
    }),
    appliance({
      name: "Electric kettle",
      category: "electric_kettle",
      roomId: kitchen.id,
      ratedWatts: 2000,
      installationDate: "2026-11-20",
      schedule: sched({
        dailyOperatingHours: 0.25,
        timeOfDayHours: { morning: 0.15, evening: 0.1 },
      }),
    }),
    appliance({
      name: "Water pump",
      category: "water_pump",
      roomId: garden.id,
      ratedWatts: 750,
      wattageSource: "preset_default",
      isPresetDefault: true,
      schedule: sched({
        dailyOperatingHours: 0.5,
        timeOfDayHours: { morning: 0.5 },
      }),
    }),
    appliance({
      name: "LED bulbs",
      category: "led_bulb",
      roomId: living.id,
      quantity: 6,
      ratedWatts: 9,
      schedule: sched({
        dailyOperatingHours: 5,
        timeOfDayHours: { evening: 4, night: 1 },
      }),
    }),
    appliance({
      name: "Wi-Fi router",
      category: "router",
      roomId: living.id,
      ratedWatts: 12,
      schedule: sched({ dailyOperatingHours: 24 }),
    }),
    appliance({
      name: "Washing machine",
      category: "washing_machine",
      roomId: bath.id,
      calculationMode: "per_cycle",
      ratedWatts: 500,
      kwhPerCycle: 0.5,
      schedule: sched({
        dailyOperatingHours: 1,
        cyclesPerWeek: 4,
        operatingDaysPerWeek: 4,
      }),
    }),
  ];

  const water = (w) => ({
    ...base(),
    householdId,
    calculationMode: "volume_based",
    applicableQuantity: 1,
    frequencyScope: "household_total",
    flowRateLpm: 0,
    minutesPerUse: 0,
    usesPerDay: 1,
    litresPerUse: 0,
    operatingDaysPerWeek: 7,
    isActive: true,
    effectiveFrom: "2026-01-01",
    flowSource: "user_entered",
    ...w,
  });
  d.waterActivities = [
    water({
      name: "Showers",
      category: "showering",
      roomId: bath.id,
      fixtureName: "Bathroom shower",
      calculationMode: "flow_based",
      applicableQuantity: 4,
      frequencyScope: "per_quantity",
      flowRateLpm: 9,
      minutesPerUse: 7,
      flowSource: "measured",
    }),
    water({
      name: "Toilet flushing",
      category: "toilet_flushing",
      roomId: bath.id,
      applicableQuantity: 4,
      frequencyScope: "per_quantity",
      litresPerUse: 6,
      usesPerDay: 4,
    }),
    water({
      name: "Hand washing",
      category: "hand_washing",
      roomId: bath.id,
      applicableQuantity: 4,
      frequencyScope: "per_quantity",
      litresPerUse: 2,
      usesPerDay: 4,
    }),
    water({
      name: "Washing dishes",
      category: "washing_dishes",
      roomId: kitchen.id,
      fixtureName: "Kitchen sink",
      litresPerUse: 40,
      usesPerDay: 2,
    }),
    water({
      name: "Laundry",
      category: "washing_clothes",
      roomId: bath.id,
      litresPerUse: 60,
      operatingDaysPerWeek: 4,
    }),
    water({
      name: "Cooking & drinking",
      category: "cooking",
      roomId: kitchen.id,
      litresPerUse: 15,
    }),
    water({
      name: "Garden watering",
      category: "gardening",
      roomId: garden.id,
      calculationMode: "flow_based",
      flowRateLpm: 8,
      minutesPerUse: 10,
      operatingDaysPerWeek: 3,
    }),
    water({
      name: "Overhead tank filling",
      category: "water_tank_filling",
      roomId: garden.id,
      litresPerUse: 500,
      tankFillRole: "supplies_modeled_activities",
    }),
  ];

  const bill = (b) => ({
    ...base(),
    householdId,
    origin: "official_bill",
    billingDays: 30,
    sewerageCharge: 0,
    previousOutstandingBalance: 0,
    additionalCharges: 0,
    adjustmentsAndDiscounts: 0,
    attachmentIds: [],
    isOfficialManualEntry: true,
    ...b,
  });
  const elec = (start, end, prev, curr, energy, fixed, status) => {
    const tax = Math.round((energy + fixed) * 0.025 * 100) / 100;
    const total = Math.round((energy + fixed + tax) * 100) / 100;
    return bill({
      utilityAccountId: elecAcct.id,
      meterId: elecMeter.id,
      utilityType: "electricity",
      providerId: elecAcct.providerId,
      providerName: "CEB",
      tariffCategory: elecAcct.tariffCategory ?? "Domestic",
      billingStartDate: start,
      billingEndDate: end,
      previousReading: prev,
      currentReading: curr,
      consumedUnits: curr - prev,
      energyOrUsageCharge: energy,
      fixedOrServiceCharge: fixed,
      taxesAndLevies: tax,
      currentPeriodTotal: total,
      totalPayable: total,
      issueDate: end,
      dueDate: status === "paid" ? "2026-12-03" : "2027-01-02",
      paymentStatus: status,
      paidAmount: status === "paid" ? total : 0,
      lastPaymentDate: status === "paid" ? "2026-11-25" : undefined,
    });
  };
  const wat = (start, end, prev, curr, usage, service, status) => {
    const tax = Math.round((usage + service) * 0.18 * 100) / 100;
    const total = Math.round((usage + service + tax) * 100) / 100;
    return bill({
      utilityAccountId: waterAcct.id,
      meterId: waterMeter.id,
      utilityType: "water",
      providerId: waterAcct.providerId,
      providerName: "NWSDB",
      tariffCategory: waterAcct.tariffCategory ?? "Domestic",
      billingStartDate: start,
      billingEndDate: end,
      previousReading: prev,
      currentReading: curr,
      consumedUnits: curr - prev,
      consumedLitres: (curr - prev) * 1000,
      energyOrUsageCharge: usage,
      fixedOrServiceCharge: service,
      taxesAndLevies: tax,
      currentPeriodTotal: total,
      totalPayable: total,
      issueDate: end,
      dueDate: status === "paid" ? "2026-12-03" : "2027-01-02",
      paymentStatus: status,
      paidAmount: status === "paid" ? total : 0,
      lastPaymentDate: status === "paid" ? "2026-11-26" : undefined,
    });
  };
  // 168 kWh (61–180 band)  212 kWh (>180 band): the slab cliff the investigation explains.
  d.bills = [
    elec("2026-10-14", "2026-11-13", 4120, 4288, 4392, 1500, "paid"),
    elec("2026-11-13", "2026-12-13", 4288, 4500, 9050, 2500, "unpaid"),
    wat("2026-10-14", "2026-11-13", 1530, 1548, 1350, 400, "paid"),
    wat("2026-11-13", "2026-12-13", 1548, 1571, 1910, 500, "unpaid"),
  ];

  const reading = (meter, date, value, source = "official_bill") => ({
    ...base(),
    householdId,
    meterId: meter.id,
    utilityType: meter.utilityType,
    readingDateTime: `${date}T07:30:00.000Z`,
    value,
    unit: meter.unit,
    source,
  });
  d.meterReadings = [
    ...d.meterReadings,
    reading(elecMeter, "2026-11-13", 4288),
    reading(elecMeter, "2026-12-13", 4500),
    reading(elecMeter, "2026-12-16", 4522, "manual"),
    reading(waterMeter, "2026-11-13", 1548),
    reading(waterMeter, "2026-12-13", 1571),
    reading(waterMeter, "2026-12-16", 1573, "manual"),
  ];
  for (const m of d.meters)
    m.currentReading = m.utilityType === "electricity" ? 4522 : 1573;

  d.consumptionEvents = [
    {
      ...base(),
      householdId,
      utilityType: "electricity",
      eventType: "increased_ac_usage",
      title: "Hot nights – AC on longer",
      startDate: "2026-11-13",
      expectedDirection: "increase",
    },
    {
      ...base(),
      householdId,
      utilityType: "electricity",
      eventType: "purchased_appliance",
      title: "New electric kettle",
      startDate: "2026-11-20",
      expectedDirection: "increase",
    },
    {
      ...base(),
      householdId,
      utilityType: "water",
      eventType: "guests_visited",
      title: "Family visiting for a week",
      startDate: "2026-11-28",
      endDate: "2026-12-05",
      expectedDirection: "increase",
    },
  ];
  return bundle;
}

async function onboard(page) {
  await page.goto(`${BASE}/login?tab=register`);
  await page.getByLabel("Full Name *").fill("Demo User");
  await page.getByLabel("Email *").fill(DEMO_EMAIL);
  await page.getByLabel(/Password \(min 8 chars\)/i).fill("Password123!");
  await page.getByRole("button", { name: /Create Account & Enter/i }).click();
  await page.waitForURL(/\/onboarding/);
  await page.getByLabel("Household Name *").fill("Demo Home");
  await page.getByLabel("Number of Occupants").fill("4");
  await page.getByRole("button", { name: /Continue/i }).click();
  await page.getByRole("button", { name: /Continue/i }).click();
  await page.getByLabel(/Monthly Electricity Budget/i).fill("9000");
  await page.getByLabel(/Last Electricity Reading/i).fill("4120");
  await page.getByLabel(/Last Water Reading/i).fill("1530");
  await page.getByRole("button", { name: /Save & Start Tracking/i }).click();
  await page.waitForURL(/\/dashboard$/);
}

async function signIn(page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email", { exact: true }).fill(DEMO_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill("Password123!");
  await page.getByRole("button", { name: /^Sign In$/i }).click();
  await page.waitForURL(/\/dashboard$/);
  await page.getByRole("heading", { name: "Demo Home" }).waitFor();
}

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    document.documentElement.classList.toggle("dark", t === "dark");
  }, theme);
}

async function shoot(page, route, file, theme = "light", scrollToText) {
  await page.goto(`${BASE}${route}`);
  await page.locator("h1").first().waitFor();
  // The floating quick-add button would cover content in a still image.
  await page.addStyleTag({
    content: "button.fixed[aria-label]{display:none!important}",
  });
  await setTheme(page, theme);
  if (scrollToText) {
    const target = page.getByText(scrollToText).first();
    await target.waitFor();
    await target.evaluate((el) => {
      const top = el.getBoundingClientRect().top + window.scrollY - 88;
      window.scrollTo(0, top);
    });
  }
  await page.waitForTimeout(2200); // let Recharts finish its entry animation
  await page.screenshot({
    path: path.join(OUT, file),
    type: "jpeg",
    quality: 82,
  });
  console.log("saved", file);
}

const browser = await chromium.launch();
const backend = createMockBackend();
await mkdir(OUT, { recursive: true });

// Phase 1: onboard through the real UI and capture the bundle the app pushes.
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  await backend.install(ctx);
  const page = await ctx.newPage();
  await onboard(page);
  for (
    let i = 0;
    i < 30 && !backend.state.bundle?.data?.households?.length;
    i++
  )
    await page.waitForTimeout(250);
  if (!backend.state.bundle)
    throw new Error("Onboarding bundle was never pushed");
  backend.state.bundle = enrichBundle(backend.state.bundle);
  await ctx.close();
}

// Phase 2: fresh browsers hydrate the enriched bundle, then capture each screen.
// Each screen is captured in light and dark (`<name>.jpg`, `<name>-dark.jpg`).
const shots = {
  mobile: [
    ["/investigate?utility=electricity", "mobile-investigate"],
    [
      "/investigate?utility=electricity",
      "mobile-root-cause",
      "What changed since the previous bill",
    ],
    ["/appliances/ranking", "mobile-ranking", "Top 10 by kWh"],
    ["/electricity/time-of-day", "mobile-time-of-day"],
    ["/water", "mobile-water"],
    ["/rooms", "mobile-rooms", "Electricity by room"],
  ],
  desktop: [["/dashboard", "desktop-dashboard"]],
};
for (const [kind, list] of Object.entries(shots)) {
  const ctx = await browser.newContext(
    kind === "mobile"
      ? {
          viewport: { width: 390, height: 844 },
          deviceScaleFactor: 2,
          isMobile: true,
          hasTouch: true,
        }
      : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 },
  );
  await backend.install(ctx);
  const page = await ctx.newPage();
  await signIn(page);
  for (const [route, name, scrollTo] of list) {
    await shoot(page, route, `${name}.jpg`, "light", scrollTo);
    await shoot(page, route, `${name}-dark.jpg`, "dark", scrollTo);
  }
  await ctx.close();
}

await browser.close();
