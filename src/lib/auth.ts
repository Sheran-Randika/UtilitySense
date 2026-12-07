import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { ensureNeonSchema } from "@/lib/neon";

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  expiresAt: string;
}

export function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function extractBearerToken(req: NextRequest): string {
  const auth = req.headers.get("authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

export async function getAuthenticatedUser(req: NextRequest): Promise<AuthenticatedUser | null> {
  const token = extractBearerToken(req);
  if (!token) return null;

  const pool = await ensureNeonSchema();
  const now = new Date().toISOString();
  const result = await pool.query<AuthenticatedUser>(
    `SELECT u.id, u.email, u.display_name AS "displayName", s.expires_at AS "expiresAt"
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > $2`,
    [hashToken(token), now]
  );
  return result.rows[0] ?? null;
}
