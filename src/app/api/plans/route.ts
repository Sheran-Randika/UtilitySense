import { NextResponse } from "next/server";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const pool = await ensureNeonSchema();
    const res = await pool.query<{
      tier: string;
      name: string;
      tagline: string;
      monthlyPriceLkr: string | number;
      annualPriceLkr: string | number;
      monthlyPriceUsd: string | number;
      annualPriceUsd: string | number;
      maxRealHouseholds: number;
      maxSharedMembers: number;
      featuresJson: string;
      highlighted: boolean;
      isActive: boolean;
      sortOrder: number;
      updatedAt: string;
    }>(
      `SELECT tier, name, tagline,
              monthly_price_lkr AS "monthlyPriceLkr",
              annual_price_lkr AS "annualPriceLkr",
              monthly_price_usd AS "monthlyPriceUsd",
              annual_price_usd AS "annualPriceUsd",
              max_real_households AS "maxRealHouseholds",
              max_shared_members AS "maxSharedMembers",
              features_json AS "featuresJson",
              highlighted,
              is_active AS "isActive",
              sort_order AS "sortOrder",
              updated_at AS "updatedAt"
       FROM package_plans
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, monthly_price_lkr ASC`
    );

    const plans = res.rows.map((r) => {
      let features: string[] = [];
      try {
        features = JSON.parse(r.featuresJson) as string[];
      } catch {
        features = [];
      }
      return {
        tier: r.tier,
        name: r.name,
        tagline: r.tagline,
        monthlyPriceLkr: Number(r.monthlyPriceLkr),
        annualPriceLkr: Number(r.annualPriceLkr),
        monthlyPriceUsd: Number(r.monthlyPriceUsd),
        annualPriceUsd: Number(r.annualPriceUsd),
        maxRealHouseholds: r.maxRealHouseholds < 0 ? null : Number(r.maxRealHouseholds),
        maxSharedMembers: Number(r.maxSharedMembers),
        features: Array.isArray(features) ? features : [],
        highlighted: Boolean(r.highlighted),
        isActive: Boolean(r.isActive),
        sortOrder: Number(r.sortOrder),
        updatedAt: r.updatedAt
      };
    });

    return NextResponse.json({ ok: true, plans });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load package catalog" },
      { status: 500 }
    );
  }
}
