import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { ensureNeonSchema, getLiveCounts } from "@/lib/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const pool = await ensureNeonSchema();
    const counts = await getLiveCounts(pool);
    const authUser = await getAuthenticatedUser(req);
    const bundleRes = authUser
      ? await pool.query(
          "SELECT bundle_key, exported_at, updated_at FROM household_sync_bundles WHERE bundle_key = $1",
          [`user:${authUser.id}`]
        )
      : await pool.query(
          "SELECT bundle_key, exported_at, updated_at FROM household_sync_bundles ORDER BY updated_at DESC LIMIT 1"
        );
    return NextResponse.json({
      ok: true,
      counts,
      lastSnapshot: bundleRes.rows[0] ?? null
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to inspect summary" },
      { status: 500 }
    );
  }
}
