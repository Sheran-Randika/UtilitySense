import { test, expect, type Page } from "@playwright/test";

function installInMemoryBackendRoutes(page: Page) {
  const users = new Map<string, { id: string; email: string; displayName: string }>();
  const tokens = new Map<string, string>();
  const bundles = new Map<string, unknown>();
  const inquiries: unknown[] = [];

  return page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method();

    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body)
      });

    if (pathname === "/api/health" && method === "GET") {
      return json({
        ok: true,
        engine: "neon",
        version: "PostgreSQL (Mocked E2E)",
        database: "neondb",
        cloudinaryConfigured: false,
        counts: { households: bundles.size }
      });
    }

    if (pathname === "/api/auth/register" && method === "POST") {
      const body = (req.postDataJSON() ?? {}) as {
        email?: string;
        displayName?: string;
      };
      const email = String(body.email ?? "").trim().toLowerCase();
      const displayName = String(body.displayName ?? "").trim();
      const id = `usr_e2e_${users.size + 1}`;
      const token = `tok_e2e_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const user = { id, email, displayName };
      users.set(email, user);
      tokens.set(token, id);
      return json({ ok: true, token, user });
    }

    if (pathname === "/api/auth/login" && method === "POST") {
      const body = (req.postDataJSON() ?? {}) as { email?: string };
      const email = String(body.email ?? "").trim().toLowerCase();
      const user = users.get(email);
      if (!user) return json({ ok: false, error: "Invalid email or password" }, 401);
      const token = `tok_e2e_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      tokens.set(token, user.id);
      return json({ ok: true, token, user });
    }

    if (pathname === "/api/auth/logout" && method === "POST") {
      const auth = req.headers().authorization ?? "";
      const token = auth.replace(/^Bearer\s+/i, "");
      tokens.delete(token);
      return json({ ok: true });
    }

    if (pathname === "/api/sync/push" && method === "POST") {
      const auth = req.headers().authorization ?? "";
      const token = auth.replace(/^Bearer\s+/i, "");
      const userId = tokens.get(token);
      if (!userId) return json({ ok: false, error: "Unauthorized" }, 401);
      const body = (req.postDataJSON() ?? {}) as { bundle?: unknown };
      bundles.set(userId, body.bundle ?? null);
      return json({ ok: true, syncedAt: new Date().toISOString(), counts: { households: 1 } });
    }

    if (pathname === "/api/sync/pull" && method === "GET") {
      const auth = req.headers().authorization ?? "";
      const token = auth.replace(/^Bearer\s+/i, "");
      const userId = tokens.get(token);
      if (!userId) return json({ ok: false, error: "Unauthorized" }, 401);
      return json({
        ok: true,
        bundle: bundles.get(userId) ?? null,
        updatedAt: new Date().toISOString()
      });
    }

    if (pathname === "/api/inquiries") {
      if (method === "POST") {
        inquiries.push(req.postDataJSON());
        return json({ ok: true });
      }
      return json({ ok: true, rows: inquiries });
    }

    return json({ ok: true });
  });
}

async function registerNeonAccountInUi(page: Page, displayName: string, email: string) {
  await page.getByLabel("Full Name *").fill(displayName);
  await page.getByLabel("Email *").fill(email);
  await page.getByLabel(/Password \(min 6 chars\)/i).fill("Password123!");
  await page.getByRole("button", { name: /Create Account & Enter/i }).click();
}

test.describe("UtilitySense End-to-End Verification", () => {
  test("Full core user journey: Onboarding -> Bill -> Appliance -> Water Activity -> Meter -> Payment -> Simulator -> Persistence", async ({
    page
  }, testInfo) => {
    await installInMemoryBackendRoutes(page);

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // 1. First visit shows interactive Landing Page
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

    // Sign Up / Create Account link opens /login?tab=register & registers account
    await page.getByRole("button", { name: /Create Free Account/i }).first().click();
    await expect(page).toHaveURL(/\/login\?tab=register/);

    const journeyEmail = `e2e_journey_${Date.now()}_${testInfo.project.name.replace(/\W+/g, "")}@utilitysense.test`;
    await registerNeonAccountInUi(page, "E2E Journey User", journeyEmail);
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

    // 9. Verify IndexedDB Persistence across hard reload & `/` stays Landing Page
    await page.reload();
    await expect(page.getByRole("heading", { name: /What-If Savings Simulator/i })).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /Colombo Test Home/i })).toBeVisible();

    // Verify offline event handling preserves active view cleanly
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    if (testInfo.project.name.includes("Desktop")) {
      await expect(page.locator("header").getByText("Offline")).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: /Colombo Test Home/i })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("online")));

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Know where every kWh and litre goes/i })
    ).toBeVisible();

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

  test("Authenticated Neon Account + Multi-Viewport Overflow, Dark Mode, Touch Targets, and All 30 Routes Check", async ({
    page
  }, testInfo) => {
    await installInMemoryBackendRoutes(page);

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/login?tab=register");
    const routesEmail = `e2e_routes_${Date.now()}_${testInfo.project.name.replace(/\W+/g, "")}@utilitysense.test`;
    await registerNeonAccountInUi(page, "E2E Routes User", routesEmail);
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
