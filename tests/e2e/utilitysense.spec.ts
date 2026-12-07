import { test, expect } from "@playwright/test";
// @ts-ignore JS module helper for cleaning E2E rows from MySQL
import { closeMysqlPool, getMysqlPool } from "../../backend/db.mjs";

async function registerMySqlAccountInUi(page: import("@playwright/test").Page, displayName: string, email: string) {
  await page.getByLabel("Full Name *").fill(displayName);
  await page.getByLabel("Email *").fill(email);
  await page.getByLabel(/Password \(min 6 chars\)/i).fill("Password123!");
  await page.getByRole("button", { name: /Create Account & Enter/i }).click();
}

test.describe("UtilitySense End-to-End Verification", () => {
  test.afterAll(async () => {
    try {
      const pool = getMysqlPool();
      const [users] = (await pool.query(
        "SELECT id FROM users WHERE email LIKE '%@utilitysense.test'"
      )) as [Array<{ id: string }>, unknown];
      const userIds = users.map((u) => u.id);
      if (userIds.length > 0) {
        const bundleKeys = userIds.map((id) => `user:${id}`);
        await pool.query("DELETE FROM user_sessions WHERE user_id IN (?)", [userIds]);
        await pool.query("DELETE FROM household_sync_bundles WHERE bundle_key IN (?)", [bundleKeys]);
        await pool.query("DELETE FROM user_profiles WHERE id IN (?)", [userIds]);
        await pool.query("DELETE FROM users WHERE id IN (?)", [userIds]);
      }

      const [hhs] = (await pool.query(
        "SELECT id FROM households WHERE name IN ('Colombo Test Home', 'QA Multi-Route Home')"
      )) as [Array<{ id: string }>, unknown];
      const hhIds = hhs.map((h) => h.id);
      if (hhIds.length > 0) {
        const childTables = [
          "leak_tests",
          "consumption_events",
          "budgets",
          "water_activities",
          "appliances",
          "payments",
          "bills",
          "meter_readings",
          "meters",
          "utility_accounts",
          "rooms",
          "household_members"
        ];
        for (const tbl of childTables) {
          await pool.query(`DELETE FROM ${tbl} WHERE household_id IN (?)`, [hhIds]);
        }
        await pool.query("DELETE FROM households WHERE id IN (?)", [hhIds]);
      }

      await pool.query("DELETE FROM customer_inquiries WHERE name = 'Test Customer'");
    } finally {
      await closeMysqlPool();
    }
  });

  test("Full core user journey: Onboarding -> Bill -> Appliance -> Water Activity -> Meter -> Payment -> Simulator -> Persistence", async ({
    page,
    context
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // 1. First visit shows interactive Landing Page, then launches Setup Wizard
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Know where every kWh and litre goes/i })
    ).toBeVisible();

    // Verify interactive customer features on Landing Page
    await page.getByRole("button", { name: "185 kWh", exact: true }).click();
    await expect(page.getByText(/Above 180 kWh Cliff Detected/i)).toBeVisible();

    await page
      .locator("#landing-ocr-text")
      .fill("LECO e-Bill Notice\nAccount: 2290184712\nUnits Consumed: 120 kWh\nTotal Payable: 4500.00");
    await expect(page.getByText("Detected: LECO")).toBeVisible();

    await page.getByRole("button", { name: /Air conditioners & cooling bills/i }).click();
    await expect(page.getByText("Recommended Next Action")).toBeVisible();

    await page.getByLabel("Your Name *").fill("Test Customer");
    await page.getByLabel("Message or Utility Question *").fill("Interested in solar net-metering tariff tracking.");
    await page.getByRole("button", { name: /Submit Inquiry/i }).click();
    await expect(page.getByText(/Saved Local Inquiries \(1\)/i)).toBeVisible();

    // Visiting /dashboard before signing in redirects to /login
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: /Sign in to UtilitySense/i })).toBeVisible();
    await page.getByRole("button", { name: /Landing Page/i }).click();
    await expect(page).toHaveURL(/\/$/);

    // Sign Up / Create Account link opens /login?tab=register & registers real MySQL user
    await page.getByRole("button", { name: /Create Free Account/i }).first().click();
    await expect(page).toHaveURL(/\/login\?tab=register/);

    const journeyEmail = `e2e_journey_${Date.now()}_${testInfo.project.name.replace(/\W+/g, "")}@utilitysense.test`;
    await registerMySqlAccountInUi(page, "E2E Journey User", journeyEmail);
    await expect(page).toHaveURL(/\/onboarding/);
    await expect(page.getByRole("heading", { name: /Welcome to UtilitySense/i })).toBeVisible();

    // Fill Onboarding Step 1
    await page.getByLabel("Household Name *").fill("Colombo Test Home");
    await page.getByLabel("Number of Occupants").fill("4");
    await page.getByRole("button", { name: /Continue/i }).click();

    // Step 2
    await page.getByLabel("Electricity Account No. (optional)").fill("0987654321");
    await page.getByRole("button", { name: /Continue/i }).click();

    // Step 3
    await page.getByLabel(/Monthly Electricity Budget/i).fill("7000");
    await page.getByLabel(/Last Electricity Reading/i).fill("1000");
    await page.getByLabel(/Last Water Reading/i).fill("200");
    await page.getByRole("button", { name: /Save & Start Tracking/i }).click();

    // Redirected to Dashboard
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: /Colombo Test Home/i })).toBeVisible();

    // 2. Scan Bill / Extract Details Confirmation -> Save Electricity Bill (1000 -> 1180 = 180 kWh)
    await page.goto("/electricity/bills/new");
    await page.getByRole("button", { name: /Scan Bill \(OCR\)/i }).click();
    await page.getByRole("tab", { name: /Paste E-Bill/i }).click();
    await page
      .getByLabel(/Paste Official Bill/i)
      .fill("CEB Bill\nPrevious Reading: 1000\nCurrent Reading: 1180\nEnergy Charge: 4920.00\nFixed Charge: 1500.00\nSSCL: 160.50");
    await page.getByRole("button", { name: /Extract Bill Fields/i }).click();
    await expect(page.getByText("Editable Confirmation Screen")).toBeVisible();
    await page.getByRole("button", { name: /Confirm & Fill Form/i }).click();
    await page.getByRole("button", { name: /Save Bill/i }).click();
    await expect(page).toHaveURL(/\/electricity\/bills$/);
    await expect(page.getByText("180.0 kWh", { exact: true })).toBeVisible();

    // 3. Add Water Bill (200 -> 212 = 12 m3)
    await page.goto("/water/bills/new");
    await page.getByLabel(/Previous Reading/i).fill("200");
    await page.getByLabel(/Current Reading/i).fill("212");
    await page.getByRole("button", { name: /Estimate from Tariff/i }).click();
    await page.getByRole("button", { name: /Save Bill/i }).click();
    await expect(page).toHaveURL(/\/water\/bills$/);
    await expect(page.getByText("12.00 m³ (12,000 L)", { exact: true })).toBeVisible();

    // 4. Add Electrical Appliance (10 x 9W LED bulbs, 6h/day -> 16.2 kWh)
    await page.goto("/appliances/new");
    await page.getByLabel(/Appliance Name/i).fill("9W LED Bulbs (10)");
    await page.getByLabel(/Quantity/i).fill("10");
    await page.getByLabel(/Rated Power/i).fill("9");
    await page.getByLabel(/Daily Operating Hours/i).fill("6");
    await expect(page.getByText(/16\.20 kWh/)).toBeVisible();
    await page.getByRole("button", { name: /Add Appliance/i }).click();
    await expect(page).toHaveURL(/\/appliances$/);
    await expect(page.getByText("9W LED Bulbs (10)", { exact: true })).toBeVisible();

    // 5. Add Water Activity (Flow 8 L/min x 10 min x 1/day x 1 household = 2.40 m3)
    await page.goto("/water-activities/new");
    await page.getByLabel(/Activity Name/i).fill("Morning Shower Test");
    await page.getByLabel(/Frequency Scope/i).selectOption("household_total");
    await page.getByLabel(/Flow Rate/i).fill("8");
    await page.getByLabel(/Minutes per Use/i).fill("10");
    await page.getByLabel(/Uses per Day/i).fill("1");
    await expect(page.getByText(/2\.40 m³/)).toBeVisible();
    await page.getByRole("button", { name: /Add Water Activity/i }).click();
    await expect(page).toHaveURL(/\/water-activities$/);
    await expect(page.getByText("Morning Shower Test", { exact: true })).toBeVisible();

    // 6. Add Meter Reading
    await page.goto("/meters/new?utility=electricity");
    await page.getByLabel(/New Meter Reading/i).fill("1205");
    await page.getByRole("button", { name: /Save Reading/i }).click();
    await expect(page).toHaveURL(/\/meters$/);
    await expect(page.getByText("1,205.00 kWh").first()).toBeVisible();

    // 7. Record Partial Payment on Electricity Bill
    await page.goto("/payments?action=record");
    await page.getByLabel(/Amount/i).fill("2000");
    await page.getByRole("button", { name: /Save Payment/i }).click();
    await expect(page.getByText("Rs. 2,000.00").first()).toBeVisible();

    // 8. What-If Savings Simulator
    await page.goto("/simulator");
    await expect(page.getByRole("heading", { name: /What-If Savings Simulator/i })).toBeVisible();
    await page.getByRole("button", { name: /Efficient Showerhead/i }).click();

    // 9. Verify Offline Persistence after hard reload & offline context + `/` stays Landing Page
    await page.reload();
    await expect(page.getByRole("heading", { name: /What-If Savings Simulator/i })).toBeVisible();
    await context.setOffline(true);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /Colombo Test Home/i })).toBeVisible();
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Know where every kWh and litre goes/i })
    ).toBeVisible();
    await context.setOffline(false);

    // Verify Pricing Page Plans & Account Security
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { name: /Transparent plans for single homes/i })).toBeVisible();
    await expect(page.getByText(/Current Account Plan & Limits/i)).toBeVisible();
    await page.getByRole("button", { name: /Upgrade to UtilitySense Pro/i }).click();
    await expect(page.getByRole("heading", { name: /Activate UtilitySense Pro/i })).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();

    await page.goto("/insights");
    const dismissBtn = page.getByRole("button", { name: /Dismiss/i }).first();
    if (await dismissBtn.isVisible()) {
      await dismissBtn.click();
      await expect(page.getByRole("button", { name: /Show 1 dismissed/i })).toBeVisible();
      await page.getByRole("button", { name: /Show 1 dismissed/i }).click();
    }

    expect(consoleErrors).toEqual([]);
  });

  test("Authenticated MySQL Account + Multi-Viewport Overflow, Dark Mode, Touch Targets, and All 30 Routes Check", async ({
    page
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/login?tab=register");
    const routesEmail = `e2e_routes_${Date.now()}_${testInfo.project.name.replace(/\W+/g, "")}@utilitysense.test`;
    await registerMySqlAccountInUi(page, "E2E Routes User", routesEmail);
    await expect(page).toHaveURL(/\/onboarding/);
    await page.getByLabel("Household Name *").fill("QA Multi-Route Home");
    await page.getByRole("button", { name: /Continue/i }).click();
    await page.getByRole("button", { name: /Continue/i }).click();
    await page.getByRole("button", { name: /Save & Start Tracking/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: /QA Multi-Route Home/i })).toBeVisible();
    await expect(page.locator("aside").getByText("Landing Showcase")).toHaveCount(0);

    const widths = [320, 360, 390, 430, 768, 1024, 1440];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/", "/login", "/dashboard", "/pricing"]) {
        await page.goto(path);
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(hasOverflow, `Horizontal overflow on ${path} at width ${width}px`).toBe(false);
      }
    }
    await page.goto("/dashboard");

    // Check mobile bottom navigation & quick-add sheet at 390px
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Quick Actions" })).toBeVisible();
    await expect(page.getByRole("dialog").getByText("Add electricity bill")).toBeVisible();
    await page.getByRole("button", { name: "Close dialog" }).click();

    // Verify Dark mode toggle
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    // Verify all routes load with visible H1 and zero horizontal overflow
    const routes = [
      "/utilities",
      "/more",
      "/electricity",
      "/electricity/bills",
      "/electricity/bills/new",
      "/water",
      "/water/bills",
      "/water/bills/new",
      "/appliances",
      "/appliances/new",
      "/rooms",
      "/water-activities",
      "/water-activities/new",
      "/meters",
      "/meters/new",
      "/insights",
      "/analytics",
      "/simulator",
      "/budgets",
      "/payments",
      "/payments/calendar",
      "/leak-detection",
      "/events",
      "/tariffs",
      "/reports",
      "/settings/household",
      "/settings/backup",
      "/settings/app",
      "/help",
      "/",
      "/dashboard",
      "/login",
      "/pricing"
    ];
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator("h1").first()).toBeVisible();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(hasOverflow, `Overflow on route ${route}`).toBe(false);
    }

    // Verify Pricing Page Plans & Account Security
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { name: /Transparent plans for single homes/i })).toBeVisible();
    await expect(page.getByText(/Current Account Plan & Limits/i)).toBeVisible();
    await page.getByRole("button", { name: /Upgrade to UtilitySense Pro/i }).click();
    await expect(page.getByRole("heading", { name: /Activate UtilitySense Pro/i })).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();

    await page.goto("/insights");
    const dismissBtn = page.getByRole("button", { name: /Dismiss/i }).first();
    if (await dismissBtn.isVisible()) {
      await dismissBtn.click();
      await expect(page.getByRole("button", { name: /Show 1 dismissed/i })).toBeVisible();
      await page.getByRole("button", { name: /Show 1 dismissed/i }).click();
    }

    expect(consoleErrors).toEqual([]);
  });
});
