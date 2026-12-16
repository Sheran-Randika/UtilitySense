import type { Pool } from "@neondatabase/serverless";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Log the real error on the server and return a generic message to the client, so database,
 * driver, SMTP or stack details never reach a browser.
 */
export function serverError(context: string, err: unknown, publicMessage = "Something went wrong. Please try again.") {
  console.error(`[api] ${context}:`, err);
  return NextResponse.json({ ok: false, error: publicMessage }, { status: 500 });
}

/** Best-effort client IP. Vercel sets x-forwarded-for; the first entry is the client. */
export function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const first = forwarded.split(",")[0]?.trim();
  return first || req.headers.get("x-real-ip") || "unknown";
}

export interface RateLimitRule {
  /** Bucket name plus the subject, e.g. `login:ip:1.2.3.4` */
  key: string;
  /** Attempts allowed per window */
  limit: number;
  /** Window length in seconds */
  windowSec: number;
}

/**
 * Atomically count an attempt against each rule (fixed window, stored in the database so it holds
 * across serverless instances). Returns the number of seconds to wait if any rule is exceeded.
 */
export async function consumeRateLimits(pool: Pool, rules: RateLimitRule[]): Promise<{ limited: boolean; retryAfterSec: number }> {
  let retryAfterSec = 0;
  for (const rule of rules) {
    const res = await pool.query<{ attempt_count: number; elapsed: number }>(
      `INSERT INTO auth_rate_limits (bucket_key, attempt_count, window_started_at)
       VALUES ($1, 1, NOW())
       ON CONFLICT (bucket_key) DO UPDATE SET
         attempt_count = CASE
           WHEN auth_rate_limits.window_started_at < NOW() - ($2::int * INTERVAL '1 second') THEN 1
           ELSE auth_rate_limits.attempt_count + 1
         END,
         window_started_at = CASE
           WHEN auth_rate_limits.window_started_at < NOW() - ($2::int * INTERVAL '1 second') THEN NOW()
           ELSE auth_rate_limits.window_started_at
         END
       RETURNING attempt_count, EXTRACT(EPOCH FROM (NOW() - window_started_at))::float AS elapsed`,
      [rule.key.slice(0, 255), Math.round(rule.windowSec)]
    );
    const row = res.rows[0];
    if (row && row.attempt_count > rule.limit) {
      retryAfterSec = Math.max(retryAfterSec, Math.ceil(rule.windowSec - Number(row.elapsed)));
    }
  }
  return { limited: retryAfterSec > 0, retryAfterSec: Math.max(1, retryAfterSec) };
}

/** Clear counters after a success (e.g. a correct password), so normal users are not locked out. */
export async function resetRateLimits(pool: Pool, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await pool.query("DELETE FROM auth_rate_limits WHERE bucket_key = ANY($1)", [keys.map((k) => k.slice(0, 255))]);
}

export function tooManyRequests(retryAfterSec: number) {
  return NextResponse.json(
    { ok: false, error: `Too many attempts. Please wait ${Math.ceil(retryAfterSec / 60)} minute(s) and try again.` },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
  );
}
