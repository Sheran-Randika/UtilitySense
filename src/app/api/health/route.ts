import { NextResponse } from "next/server";
import { ensureNeonSchema, getLiveCounts, isNeonConfigured } from "@/lib/neon";
import { isCloudinaryConfigured } from "@/lib/cloudinary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isNeonConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        engine: "neon",
        cloudinaryConfigured: isCloudinaryConfigured(),
        error: "DATABASE_URL is not configured. Add your Neon PostgreSQL URL to .env.local or Vercel env vars."
      },
      { status: 503 }
    );
  }

  try {
    const pool = await ensureNeonSchema();
    const ver = await pool.query<{ version: string }>("SELECT version()");
    const counts = await getLiveCounts(pool);
    return NextResponse.json({
      ok: true,
      engine: "neon",
      version: String(ver.rows[0]?.version ?? "PostgreSQL").split(",")[0],
      database: "neondb",
      cloudinaryConfigured: isCloudinaryConfigured(),
      counts
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        engine: "neon",
        cloudinaryConfigured: isCloudinaryConfigured(),
        error: err instanceof Error ? err.message : "Neon PostgreSQL connection unavailable"
      },
      { status: 503 }
    );
  }
}
