import { NextRequest, NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const authCheck = await requireSuperadmin(req);
  if (!authCheck.ok) return authCheck.response;

  const body = (await req.json().catch(() => ({}))) as {
    action?: "upsert" | "delete";
    tier?: string;
    name?: string;
    tagline?: string;
    monthlyPriceLkr?: number;
    annualPriceLkr?: number;
    monthlyPriceUsd?: number;
    annualPriceUsd?: number;
    maxRealHouseholds?: number | null;
    maxSharedMembers?: number;
    features?: string[];
    highlighted?: boolean;
    isActive?: boolean;
    sortOrder?: number;
  };

  const tier = String(body.tier ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_");

  if (!tier || tier.length < 2 || tier.length > 48) {
    return NextResponse.json(
      { ok: false, error: "Package tier slug must be 2–48 alphanumeric/underscore characters." },
      { status: 400 }
    );
  }

  const pool = await ensureNeonSchema();

  if (body.action === "delete") {
    if (tier === "free" || tier === "pro" || tier === "family_pro") {
      return NextResponse.json(
        { ok: false, error: "Built-in base packages cannot be deleted (you can customize or deactivate non-free plans)." },
        { status: 400 }
      );
    }
    await pool.query("DELETE FROM package_plans WHERE tier = $1", [tier]);
    return NextResponse.json({ ok: true, deletedTier: tier });
  }

  const name = String(body.name ?? "").trim();
  const tagline = String(body.tagline ?? "").trim();
  if (!name || !tagline) {
    return NextResponse.json({ ok: false, error: "Package name and tagline are required." }, { status: 400 });
  }

  const monthlyPriceLkr = Math.max(0, Number(body.monthlyPriceLkr) || 0);
  const annualPriceLkr = Math.max(0, Number(body.annualPriceLkr) || 0);
  const monthlyPriceUsd = Math.max(0, Number(body.monthlyPriceUsd) || 0);
  const annualPriceUsd = Math.max(0, Number(body.annualPriceUsd) || 0);
  const rawMaxHomes = body.maxRealHouseholds;
  const maxRealHouseholds =
    rawMaxHomes === null || rawMaxHomes === undefined || Number(rawMaxHomes) < 0
      ? -1
      : Math.max(1, Math.round(Number(rawMaxHomes)));
  const maxSharedMembers = Math.max(1, Math.round(Number(body.maxSharedMembers) || 1));
  const features = Array.isArray(body.features)
    ? body.features.map((f) => String(f).trim()).filter(Boolean)
    : [];
  const highlighted = Boolean(body.highlighted);
  const isActive = tier === "free" ? true : body.isActive !== false;
  const sortOrder = Math.max(1, Math.round(Number(body.sortOrder) || 10));
  const now = new Date().toISOString();

  await pool.query(
    `INSERT INTO package_plans
       (tier, name, tagline, monthly_price_lkr, annual_price_lkr, monthly_price_usd, annual_price_usd,
        max_real_households, max_shared_members, features_json, highlighted, is_active, sort_order, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (tier) DO UPDATE SET
       name = EXCLUDED.name,
       tagline = EXCLUDED.tagline,
       monthly_price_lkr = EXCLUDED.monthly_price_lkr,
       annual_price_lkr = EXCLUDED.annual_price_lkr,
       monthly_price_usd = EXCLUDED.monthly_price_usd,
       annual_price_usd = EXCLUDED.annual_price_usd,
       max_real_households = EXCLUDED.max_real_households,
       max_shared_members = EXCLUDED.max_shared_members,
       features_json = EXCLUDED.features_json,
       highlighted = EXCLUDED.highlighted,
       is_active = EXCLUDED.is_active,
       sort_order = EXCLUDED.sort_order,
       updated_at = EXCLUDED.updated_at`,
    [
      tier,
      name,
      tagline,
      monthlyPriceLkr,
      annualPriceLkr,
      monthlyPriceUsd,
      annualPriceUsd,
      maxRealHouseholds,
      maxSharedMembers,
      JSON.stringify(features),
      highlighted,
      isActive,
      sortOrder,
      now
    ]
  );

  return NextResponse.json({
    ok: true,
    plan: {
      tier,
      name,
      tagline,
      monthlyPriceLkr,
      annualPriceLkr,
      monthlyPriceUsd,
      annualPriceUsd,
      maxRealHouseholds: maxRealHouseholds < 0 ? null : maxRealHouseholds,
      maxSharedMembers,
      features,
      highlighted,
      isActive,
      sortOrder,
      updatedAt: now
    }
  });
}
