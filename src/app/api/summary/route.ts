import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { ensureNeonSchema, getLiveCounts } from "@/lib/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
    }

    const pool = await ensureNeonSchema();
    const bundleRes = await pool.query(
      "SELECT bundle_key, exported_at, updated_at FROM household_sync_bundles WHERE bundle_key = $1",
      [`user:${authUser.id}`]
    );

    const counts = authUser.role === "superadmin" ? await getLiveCounts(pool) : undefined;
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
