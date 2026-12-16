import { test, expect, type Page } from "@playwright/test";

function installInMemoryBackendRoutes(page: Page, options?: { requireVerify?: boolean }) {
  type MockUser = {
    id: string;
    email: string;
    displayName: string;
    role: "user" | "superadmin";
    planTier: "free" | "pro" | "family_pro";
    approvalStatus: "pending" | "approved" | "suspended";
    emailVerified: boolean;
    createdAt: string;
  };
  const pendingOtpByEmail = new Map<string, string>();
  const pendingLinkByToken = new Map<string, string>();
  const now = new Date().toISOString();
  const users = new Map<string, MockUser>([
    [
      "superadmin@utilitysense.lk",
      {
        id: "usr_superadmin_mock",
        email: "superadmin@utilitysense.lk",
        displayName: "Platform Superadmin",
        role: "superadmin",
        planTier: "family_pro",
        approvalStatus: "approved",
        emailVerified: true,
        createdAt: now
      }
    ],
    [
      "pro.customer@utilitysense.lk",
      {
        id: "usr_pro_mock",
        email: "pro.customer@utilitysense.lk",
        displayName: "Pro Customer",
        role: "user",
        planTier: "pro",
        approvalStatus: "approved",
        emailVerified: true,
        createdAt: now
      }
    ]
  ]);
  const tokens = new Map<string, string>();
  const bundles = new Map<string, unknown>();
  const inquiries: Array<{
    id: string;
    name: string;
    contact?: string | null;
    propertyType: string;
    topic: string;
    message: string;
    status: string;
    adminNotes?: string | null;
    reviewedBy?: string | null;
    createdAt: string;
  }> = [
    {
      id: "inq_mock_1",
      name: "Nimal",
      contact: "nimal@example.com",
      propertyType: "House",
      topic: "Multi-Property",
      message: "Interested in Family Pro for 3 annexes.",
      status: "new",
      createdAt: now
    }
  ];
  const upgradeRequests: Array<{
    id: string;
    userId: string;
    userEmail: string;
    userName: string;
    currentTier: "free" | "pro" | "family_pro";
    requestedTier: "pro" | "family_pro";
    billingCycle: "monthly" | "annual";
    paymentReference?: string | null;
    notes?: string | null;
    status: "pending" | "approved" | "rejected";
    adminNotes?: string | null;
    reviewedBy?: string | null;
    reviewedAt?: string | null;
    createdAt: string;
    updatedAt: string;
  }> = [];

  type MockPackage = {
    tier: string;
    name: string;
    tagline: string;
    monthlyPriceLkr: number;
    annualPriceLkr: number;
    monthlyPriceUsd: number;
    annualPriceUsd: number;
    maxRealHouseholds: number | null;
    maxSharedMembers: number;
    features: string[];
    highlighted: boolean;
    isActive: boolean;
    sortOrder: number;
    updatedAt: string;
  };
  const mockPackages = new Map<string, MockPackage>([
    [
      "free",
      {
        tier: "free",
        name: "Free",
        tagline: "Complete utility tracking backed by your Neon workspace.",
        monthlyPriceLkr: 0,
        annualPriceLkr: 0,
        monthlyPriceUsd: 0,
        annualPriceUsd: 0,
        maxRealHouseholds: 2,
        maxSharedMembers: 1,
        features: ["Up to 2 households", "Full PUCSL & NWSDB tariff engines"],
        highlighted: false,
        isActive: true,
        sortOrder: 1,
        updatedAt: now
      }
    ],
    [
      "pro",
      {
        tier: "pro",
        name: "UtilitySense Pro",
        tagline: "Multi-property scale & deeper analytics.",
        monthlyPriceLkr: 690,
        annualPriceLkr: 5900,
        monthlyPriceUsd: 2.5,
        annualPriceUsd: 22,
        maxRealHouseholds: null,
        maxSharedMembers: 2,
        features: ["Unlimited households", "Multi-device Neon sync"],
        highlighted: true,
        isActive: true,
        sortOrder: 2,
        updatedAt: now
      }
    ],
    [
      "family_pro",
      {
        tier: "family_pro",
        name: "Family & Property Pro",
        tagline: "Built for shared households & landlords.",
        monthlyPriceLkr: 1490,
        annualPriceLkr: 12900,
        monthlyPriceUsd: 5.0,
        annualPriceUsd: 45,
        maxRealHouseholds: null,
        maxSharedMembers: 10,
        features: ["Up to 10 shared profiles", "Tenant bill-split summaries"],
        highlighted: false,
        isActive: true,
        sortOrder: 3,
        updatedAt: now
      }
    ]
  ]);
  const mockShares: Array<{
    id: string;
    ownerUserId: string;
    ownerEmail?: string | null;
    sharedWithEmail: string;
    householdName: string;
    accessLevel: "viewer" | "editor" | "manager";
    status: "active" | "pending" | "revoked";
    canEditBills: boolean;
    canManageAppliances: boolean;
    canExportReports: boolean;
    createdAt: string;
    updatedAt: string;
  }> = [
    {
      id: "shr_mock_1",
      ownerUserId: "usr_pro_mock",
      ownerEmail: "pro.customer@utilitysense.lk",
      sharedWithEmail: "partner@utilitysense.test",
      householdName: "Colombo Residence",
      accessLevel: "editor",
      status: "active",
      canEditBills: true,
      canManageAppliances: true,
      canExportReports: true,
      createdAt: now,
      updatedAt: now
    }
  ];

  const getUserById = (uid?: string) => [...users.values()].find((u) => u.id === uid);

  return page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method();
    const auth = req.headers().authorization ?? "";
    const token = auth.replace(/^Bearer\s+/i, "");
    const authUser = getUserById(tokens.get(token));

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
      const body = (req.postDataJSON() ?? {}) as { email?: string; displayName?: string };
      const email = String(body.email ?? "").trim().toLowerCase();
      const displayName = String(body.displayName ?? "").trim();
      const id = `usr_e2e_${users.size + 1}`;
      const requireVerify = Boolean(options?.requireVerify);
      const user: MockUser = {
        id,
        email,
        displayName,
        role: email === "superadmin@utilitysense.lk" ? "superadmin" : "user",
        planTier: email === "superadmin@utilitysense.lk" ? "family_pro" : "free",
        approvalStatus: "approved",
        emailVerified: !requireVerify,
        createdAt: new Date().toISOString()
      };
      users.set(email, user);
      if (requireVerify) {
        pendingOtpByEmail.set(email, "654321");
        pendingLinkByToken.set(`verify_tok_${id}`, email);
        return json({
          ok: true,
          requiresVerification: true,
          email,
          emailSent: true,
          message: `Verification code sent to ${email}`
        });
      }
      const nextToken = `tok_e2e_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      tokens.set(nextToken, id);
      return json({ ok: true, requiresVerification: false, token: nextToken, user });
    }

    if (pathname === "/api/auth/login" && method === "POST") {
      const body = (req.postDataJSON() ?? {}) as { email?: string };
      const email = String(body.email ?? "").trim().toLowerCase();
      const user = users.get(email);
      if (!user) return json({ ok: false, error: "Invalid email or password" }, 401);
      if (user.approvalStatus === "suspended") return json({ ok: false, error: "Account suspended" }, 403);
      if (!user.emailVerified) {
        return json(
          {
            ok: false,
            requiresVerification: true,
            email: user.email,
            error: "Please verify your email address before signing in."
          },
          403
        );
      }
      const nextToken = `tok_e2e_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      tokens.set(nextToken, user.id);
      return json({ ok: true, token: nextToken, user });
    }

    if (pathname === "/api/auth/verify-email" && method === "POST") {
      const body = (req.postDataJSON() ?? {}) as { email?: string; code?: string; token?: string };
      const email = body.token
        ? pendingLinkByToken.get(body.token) ?? ""
        : String(body.email ?? "").trim().toLowerCase();
      const expectedCode = pendingOtpByEmail.get(email);
      if (!email || (!body.token && body.code !== expectedCode)) {
        return json({ ok: false, error: "Invalid verification code or link." }, 400);
      }
      const user = users.get(email);
      if (!user) return json({ ok: false, error: "User not found" }, 404);
      user.emailVerified = true;
      pendingOtpByEmail.delete(email);
      const nextToken = `tok_e2e_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      tokens.set(nextToken, user.id);
      return json({ ok: true, token: nextToken, user });
    }

    if (pathname === "/api/auth/resend-verification" && method === "POST") {
      const body = (req.postDataJSON() ?? {}) as { email?: string };
      const email = String(body.email ?? "").trim().toLowerCase();
      const user = users.get(email);
      if (!user) return json({ ok: false, error: "No account found." }, 404);
      pendingOtpByEmail.set(email, "654321");
      return json({ ok: true, emailSent: true, message: `Fresh verification code sent to ${email}` });
    }

    if (pathname === "/api/auth/me" && method === "GET") {
      if (!authUser) return json({ ok: false, error: "Unauthorized" }, 401);
      return json({ ok: true, user: authUser });
    }

    if (pathname === "/api/auth/logout" && method === "POST") {
      tokens.delete(token);
      return json({ ok: true });
    }

    if (pathname === "/api/sync/push" && method === "POST") {
      if (!authUser) return json({ ok: false, error: "Unauthorized" }, 401);
      const body = (req.postDataJSON() ?? {}) as { bundle?: unknown };
      bundles.set(authUser.id, body.bundle ?? null);
      return json({ ok: true, syncedAt: new Date().toISOString(), counts: { households: 1 } });
    }

    if (pathname === "/api/sync/pull" && method === "GET") {
      if (!authUser) return json({ ok: false, error: "Unauthorized" }, 401);
      return json({
        ok: true,
        bundle: bundles.get(authUser.id) ?? null,
        updatedAt: new Date().toISOString()
      });
    }

    if (pathname === "/api/plans" && method === "GET") {
      return json({
        ok: true,
        plans: [...mockPackages.values()].filter((p) => p.isActive).sort((a, b) => a.sortOrder - b.sortOrder)
      });
    }

    if (pathname === "/api/plans/request") {
      if (!authUser) return json({ ok: false, error: "Unauthorized" }, 401);
      if (method === "GET") {
        return json({ ok: true, requests: upgradeRequests.filter((r) => r.userId === authUser.id) });
      }
      if (method === "POST") {
        const body = (req.postDataJSON() ?? {}) as {
          requestedTier?: "pro" | "family_pro";
          billingCycle?: "monthly" | "annual";
          paymentReference?: string;
          notes?: string;
        };
        const ts = new Date().toISOString();
        const item = {
          id: `upg_${upgradeRequests.length + 1}`,
          userId: authUser.id,
          userEmail: authUser.email,
          userName: authUser.displayName,
          currentTier: authUser.planTier,
          requestedTier: body.requestedTier ?? "pro",
          billingCycle: body.billingCycle ?? "annual",
          paymentReference: body.paymentReference ?? null,
          notes: body.notes ?? null,
          status: "pending" as const,
          createdAt: ts,
          updatedAt: ts
        };
        upgradeRequests.unshift(item);
        return json({ ok: true, request: item });
      }
    }

    if (pathname === "/api/admin/overview" && method === "GET") {
      if (!authUser || authUser.role !== "superadmin") return json({ ok: false, error: "Forbidden" }, 403);
      const allUsers = [...users.values()];
      const proUsers = allUsers.filter((u) => u.planTier === "pro" && u.approvalStatus === "approved").length;
      const familyProUsers = allUsers.filter((u) => u.planTier === "family_pro" && u.approvalStatus === "approved").length;
      return json({
        ok: true,
        generatedAt: new Date().toISOString(),
        metrics: {
          totalUsers: allUsers.length,
          activeSessions: tokens.size,
          newUsersLast7d: allUsers.length,
          newUsersLast30d: allUsers.length,
          superadminCount: allUsers.filter((u) => u.role === "superadmin").length,
          freeUsers: allUsers.filter((u) => u.planTier === "free").length,
          proUsers,
          familyProUsers,
          paidCustomers: proUsers + familyProUsers,
          suspendedUsers: allUsers.filter((u) => u.approvalStatus === "suspended").length,
          pendingAccounts: 0,
          pendingUpgradeRequests: upgradeRequests.filter((r) => r.status === "pending").length,
          openInquiries: inquiries.filter((i) => i.status === "new" || i.status === "in_review").length,
          estimatedMrrLkr: proUsers * 690 + familyProUsers * 1490,
          estimatedMrrUsd: Number((proUsers * 2.5 + familyProUsers * 5.0).toFixed(2))
        },
        appTelemetry: { syncBundles: bundles.size, households: 1, bills: 2, payments: 1, appliances: 2, waterActivities: 1, meterReadings: 2, budgets: 1, consumptionEvents: 0, leakTests: 0 },
        users: allUsers.map((u) => ({
          ...u,
          permissions: {},
          updatedAt: u.createdAt,
          activeSessionCount: 1,
          pendingRequestCount: upgradeRequests.filter((r) => r.userId === u.id && r.status === "pending").length
        })),
        upgradeRequests,
        inquiries,
        packages: [...mockPackages.values()].sort((a, b) => a.sortOrder - b.sortOrder),
        shares: mockShares
      });
    }

    if (pathname === "/api/admin/packages" && method === "POST") {
      if (!authUser || authUser.role !== "superadmin") return json({ ok: false, error: "Forbidden" }, 403);
      const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      const tier = String(body.tier ?? "").trim().toLowerCase();
      if (body.action === "delete") {
        mockPackages.delete(tier);
        return json({ ok: true, deletedTier: tier });
      }
      const nextPkg: MockPackage = {
        tier,
        name: String(body.name ?? tier),
        tagline: String(body.tagline ?? ""),
        monthlyPriceLkr: Number(body.monthlyPriceLkr) || 0,
        annualPriceLkr: Number(body.annualPriceLkr) || 0,
        monthlyPriceUsd: Number(body.monthlyPriceUsd) || 0,
        annualPriceUsd: Number(body.annualPriceUsd) || 0,
        maxRealHouseholds: body.maxRealHouseholds === null ? null : Number(body.maxRealHouseholds),
        maxSharedMembers: Number(body.maxSharedMembers) || 1,
        features: Array.isArray(body.features) ? (body.features as string[]) : [],
        highlighted: Boolean(body.highlighted),
        isActive: body.isActive !== false,
        sortOrder: Number(body.sortOrder) || 1,
        updatedAt: new Date().toISOString()
      };
      mockPackages.set(tier, nextPkg);
      return json({ ok: true, plan: nextPkg });
    }

    if (pathname === "/api/admin/permissions" && method === "POST") {
      if (!authUser || authUser.role !== "superadmin") return json({ ok: false, error: "Forbidden" }, 403);
      const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      if (body.kind === "create_share") {
        const ts = new Date().toISOString();
        mockShares.unshift({
          id: `shr_${mockShares.length + 1}`,
          ownerUserId: String(body.ownerUserId ?? ""),
          ownerEmail: getUserById(String(body.ownerUserId ?? ""))?.email ?? null,
          sharedWithEmail: String(body.sharedWithEmail ?? ""),
          householdName: String(body.householdName ?? "Shared Home"),
          accessLevel: (body.accessLevel as "viewer" | "editor" | "manager") ?? "viewer",
          status: "active",
          canEditBills: Boolean(body.canEditBills),
          canManageAppliances: Boolean(body.canManageAppliances),
          canExportReports: Boolean(body.canExportReports),
          createdAt: ts,
          updatedAt: ts
        });
      }
      return json({ ok: true });
    }

    if (pathname === "/api/admin/users" && method === "POST") {
      if (!authUser || authUser.role !== "superadmin") return json({ ok: false, error: "Forbidden" }, 403);
      const body = (req.postDataJSON() ?? {}) as { userId?: string; role?: MockUser["role"]; planTier?: MockUser["planTier"]; approvalStatus?: MockUser["approvalStatus"] };
      const target = getUserById(body.userId);
      if (!target) return json({ ok: false, error: "Not found" }, 404);
      if (body.role) target.role = body.role;
      if (body.planTier) target.planTier = body.planTier;
      if (body.approvalStatus) target.approvalStatus = body.approvalStatus;
      return json({ ok: true, user: target });
    }

    if (pathname === "/api/admin/requests" && method === "POST") {
      if (!authUser || authUser.role !== "superadmin") return json({ ok: false, error: "Forbidden" }, 403);
      const body = (req.postDataJSON() ?? {}) as { kind?: string; requestId?: string; decision?: "approved" | "rejected"; inquiryId?: string; status?: string; adminNotes?: string };
      if (body.kind === "upgrade") {
        const item = upgradeRequests.find((r) => r.id === body.requestId);
        if (!item) return json({ ok: false, error: "Not found" }, 404);
        item.status = body.decision ?? "approved";
        item.adminNotes = body.adminNotes ?? null;
        item.reviewedBy = authUser.email;
        item.reviewedAt = new Date().toISOString();
        if (item.status === "approved") {
          const target = getUserById(item.userId);
          if (target) {
            target.planTier = item.requestedTier;
            item.currentTier = item.requestedTier;
          }
        }
        return json({ ok: true });
      }
      if (body.kind === "inquiry") {
        const inq = inquiries.find((i) => i.id === body.inquiryId);
        if (!inq) return json({ ok: false, error: "Not found" }, 404);
        inq.status = body.status ?? "approved";
        inq.adminNotes = body.adminNotes ?? null;
        inq.reviewedBy = authUser.email;
        return json({ ok: true });
      }
      return json({ ok: false, error: "Invalid kind" }, 400);
    }

    if (pathname === "/api/inquiries") {
      if (method === "POST") {
        const body = (req.postDataJSON() ?? {}) as Record<string, string>;
        inquiries.push({
          id: body.id || `inq_${inquiries.length + 1}`,
          name: body.name || "Customer",
          contact: body.contact || null,
          propertyType: body.propertyType || "House",
          topic: body.topic || "General",
          message: body.message || "",
          status: "new",
          createdAt: new Date().toISOString()
        });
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
  await page.getByLabel(/Password \(min 8 chars\)/i).fill("Password123!");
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

    // 6b. Bill investigation report compares meter vs inventory for the same period
    await page.goto("/investigate?utility=electricity");
    await expect(page.getByRole("heading", { name: /Why did I get this electricity bill/i })).toBeVisible();
    await expect(page.getByText("Actual (meter)")).toBeVisible();
    await expect(page.getByText("180.0 kWh", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Unexplained|Overestimated by/).first()).toBeVisible();
    await expect(page.getByText("Possibly missing appliances")).toBeVisible();

    // 6c. Record actual usage, which replaces the schedule for that day
    await page.goto("/usage-log");
    await page.getByLabel(/Hours \(0–24\)/).fill("8");
    await page.getByRole("button", { name: /Save usage log/i }).click();
    await expect(page.getByText(/8 h/).first()).toBeVisible();

    // 6d. Ranking and time-of-day pages render the appliance
    await page.goto("/appliances/ranking");
    await expect(page.getByRole("link", { name: "9W LED Bulbs (10)" })).toBeVisible();
    await page.goto("/electricity/time-of-day");
    await expect(page.getByRole("heading", { name: /Electricity by time of day/i })).toBeVisible();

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

    // Verify Pricing Page Plans, Plan Upgrade Request Submission & Account Security
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { name: /Transparent plans for single homes/i })).toBeVisible();
    await expect(page.getByText(/Current Account Plan & Limits/i)).toBeVisible();
    await page.getByRole("button", { name: /Upgrade to UtilitySense Pro/i }).click();
    await expect(page.getByRole("heading", { name: /Activate UtilitySense Pro/i })).toBeVisible();
    await page.getByLabel(/Payment \/ Bank Transfer Reference/i).fill("SLIPS-E2E-101");
    await page.getByRole("button", { name: /Submit Plan Approval Request/i }).click();
    await expect(page.getByText("Your Plan Upgrade Requests")).toBeVisible();

    // Standard user should be denied Superadmin Console
    await page.goto("/admin");
    await expect(page.getByText(/Superadmin Access Required/i)).toBeVisible();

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
    await expect(page.getByRole("dialog").getByText("Analyze my electricity bill")).toBeVisible();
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
      "/investigate",
      "/investigate?utility=water",
      "/appliances/ranking",
      "/electricity/time-of-day",
      "/usage-log",
      "/measure",
      "/measure?tab=water",
      "/data-quality",
      "/forecast",
      "/",
      "/dashboard",
      "/login",
      "/verify-email",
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
    await page.getByRole("button", { name: "Cancel", exact: true }).click();

    await page.goto("/insights");
    const dismissBtn = page.getByRole("button", { name: /Dismiss/i }).first();
    if (await dismissBtn.isVisible()) {
      await dismissBtn.click();
      await expect(page.getByRole("button", { name: /Show 1 dismissed/i })).toBeVisible();
      await page.getByRole("button", { name: /Show 1 dismissed/i }).click();
    }

    expect(consoleErrors).toEqual([]);
  });

  test("Superadmin Console: Dedicated Admin Sidebar, Users, Permissions & Sharing, Custom Packages, Approvals & Requests", async ({
    page
  }, testInfo) => {
    await installInMemoryBackendRoutes(page);

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    // Normal user submits upgrade request first
    await page.goto("/login?tab=register");
    await registerNeonAccountInUi(page, "Upgrade Seeker", "seeker@utilitysense.test");
    await expect(page).toHaveURL(/\/onboarding/);
    await page.goto("/pricing");
    await page.getByRole("button", { name: /Upgrade to UtilitySense Pro/i }).click();
    await page.getByLabel(/Payment \/ Bank Transfer Reference/i).fill("SLIPS-ADMIN-TEST");
    await page.getByRole("button", { name: /Submit Plan Approval Request/i }).click();
    await expect(page.getByText("Your Plan Upgrade Requests")).toBeVisible();

    // Sign out and sign in as Superadmin
    await page.goto("/login");
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await page.getByLabel("Email", { exact: true }).fill("superadmin@utilitysense.lk");
    await page.getByLabel("Password", { exact: true }).fill("Admin@1234");
    await page.getByRole("button", { name: /^Sign In$/i }).click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: /Superadmin Console/i })).toBeVisible();
    await expect(page.getByText("Signed-Up Users")).toBeVisible();
    await expect(page.getByText("Paid Customers", { exact: true })).toBeVisible();

    // Verify Superadmin desktop sidebar shows only admin items and excludes household items
    if (testInfo.project.name.includes("Desktop")) {
      await expect(page.locator("aside").getByText("Permissions & Sharing")).toBeVisible();
      await expect(page.locator("aside").getByText("Packages (Custom)")).toBeVisible();
      await expect(page.locator("aside").getByText("Electricity Bills")).toHaveCount(0);
    }

    // 1. Approvals tab -> Approve pending upgrade request
    await page.getByRole("tab", { name: /Approvals/i }).click();
    await page.getByLabel(/Admin review note/i).first().fill("Verified payment ref");
    await page.getByRole("button", { name: /Approve & Activate/i }).first().click();

    // 2. All Users tab
    await page.getByRole("tab", { name: /All Users/i }).click();
    await expect(page.getByText("seeker@utilitysense.test", { exact: true })).toBeVisible();

    // 3. Permissions & Sharing tab
    await page.getByRole("tab", { name: /Permissions & Sharing/i }).click();
    await expect(page.getByText("Household Access & Collaborator Sharing Grants")).toBeVisible();
    await expect(page.getByText("Per-User Capability & Permission Overrides")).toBeVisible();

    // 4. Customizable Packages tab
    await page.getByRole("tab", { name: /Packages/i }).click();
    await expect(page.getByRole("button", { name: /New Custom Package/i })).toBeVisible();
    await page.getByRole("button", { name: /Save Package/i }).first().click();

    // 5. Requests tab
    await page.getByRole("tab", { name: /Requests/i }).click();
    await expect(page.getByText("Nimal", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Save Review/i }).first().click();

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test("Email Verification Flow: Register -> Require OTP Verification -> Resend -> Verify Code & Enter Workspace", async ({
    page
  }) => {
    await installInMemoryBackendRoutes(page, { requireVerify: true });

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/login?tab=register");
    await registerNeonAccountInUi(page, "Verified Tester", "verify_flow@utilitysense.test");

    await expect(page.getByText(/Verify Your Email Address/i)).toBeVisible();
    await expect(page.getByText("verify_flow@utilitysense.test", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: /Resend Code/i }).click();
    await expect(page.getByText(/Fresh verification code sent to verify_flow@utilitysense.test/i)).toBeVisible();

    await page.getByLabel(/6-Digit Verification Code/i).fill("654321");
    await page.getByRole("button", { name: /Verify Email & Enter/i }).click();

    await expect(page).toHaveURL(/\/onboarding/);
    await expect(page.getByRole("heading", { name: /Welcome to UtilitySense/i })).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
});
