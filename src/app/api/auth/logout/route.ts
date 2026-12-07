import { NextRequest, NextResponse } from "next/server";
import { extractBearerToken, hashToken } from "@/lib/auth";
import { ensureNeonSchema, isNeonConfigured } from "@/lib/neon";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const token = extractBearerToken(req);
  if (token && isNeonConfigured()) {
    try {
      const pool = await ensureNeonSchema();
      await pool.query("DELETE FROM user_sessions WHERE token_hash = $1", [hashToken(token)]);
    } catch {
      // Allow logout to complete even if database is unreachable
    }
  }
  return NextResponse.json({ ok: true });
}
