import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { hashToken, verifyPassword } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  if (!email || !password) {
    return NextResponse.json({ ok: false, error: "Email and password are required." }, { status: 400 });
  }

  try {
    const pool = await ensureNeonSchema();
    const res = await pool.query<{
      id: string;
      email: string;
      displayName: string;
      passwordHash: string;
      passwordSalt: string;
    }>(
      `SELECT id, email, display_name AS "displayName", password_hash AS "passwordHash", password_salt AS "passwordSalt"
       FROM users WHERE email = $1`,
      [email]
    );

    const user = res.rows[0];
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      return NextResponse.json({ ok: false, error: "Invalid email or password." }, { status: 401 });
    }

    const now = new Date().toISOString();
    const rawToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await pool.query(
      `INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at)
       VALUES ($1, $2, $3, $4)`,
      [hashToken(rawToken), user.id, expiresAt, now]
    );

    return NextResponse.json({
      ok: true,
      token: rawToken,
      user: { id: user.id, email: user.email, displayName: user.displayName }
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Sign in failed" },
      { status: 500 }
    );
  }
}
