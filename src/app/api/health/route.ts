import { NextResponse } from "next/server";
import { ensureNeonSchema, isNeonConfigured } from "@/lib/neon";
import { isCloudinaryConfigured } from "@/lib/cloudinary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public liveness check. Deliberately reveals nothing about the database product, version,
 * name, configuration or record counts, and never returns raw error text.
 */
export async function GET() {
  const attachmentsEnabled = isCloudinaryConfigured();
  if (!isNeonConfigured()) {
    return NextResponse.json({ ok: false, attachmentsEnabled, error: "Cloud sync is unavailable." }, { status: 503 });
  }
  try {
    const pool = await ensureNeonSchema();
    await pool.query("SELECT 1");
    return NextResponse.json({ ok: true, attachmentsEnabled });
  } catch (err) {
    console.error("[api] health:", err);
    return NextResponse.json({ ok: false, attachmentsEnabled, error: "Cloud sync is unavailable." }, { status: 503 });
  }
}
