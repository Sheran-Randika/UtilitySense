import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json(
        { ok: false, error: "Authentication required. Please sign in." },
        { status: 401 }
      );
    }

    const pool = await ensureNeonSchema();
    const bundleKey = `user:${authUser.id}`;
    const res = await pool.query<{ payload_json: string; updated_at: string }>(
      "SELECT payload_json, updated_at FROM household_sync_bundles WHERE bundle_key = $1",
      [bundleKey]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ ok: true, bundle: null });
    }

    const bundle = JSON.parse(res.rows[0].payload_json);
    return NextResponse.json({ ok: true, bundle, updatedAt: res.rows[0].updated_at });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Neon sync pull failed" },
      { status: 500 }
    );
  }
}
