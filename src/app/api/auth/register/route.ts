import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { hashPassword, hashToken, isSuperadminEmail } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    displayName?: string;
    password?: string;
  };
  const email = String(body.email ?? "").trim().toLowerCase();
  const displayName = String(body.displayName ?? "").trim();
  const password = String(body.password ?? "");

  if (!email || !email.includes("@") || !displayName || password.length < 6) {
    return NextResponse.json(
      { ok: false, error: "Valid email, display name, and password (6+ characters) are required." },
      { status: 400 }
    );
  }

  try {
    const pool = await ensureNeonSchema();
    const now = new Date().toISOString();
    const userId = `usr_${crypto.randomUUID()}`;
    const salt = crypto.randomBytes(16).toString("hex");
    const pwHash = hashPassword(password, salt);
    const isAdmin = isSuperadminEmail(email);
    const role = isAdmin ? "superadmin" : "user";
    const planTier = isAdmin ? "family_pro" : "free";
    const approvalStatus = "approved";

    await pool.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, role, plan_tier, approval_status, last_login_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [userId, email, displayName, pwHash, salt, role, planTier, approvalStatus, now, now, now]
    );

    const rawToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await pool.query(
      `INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at)
       VALUES ($1, $2, $3, $4)`,
      [hashToken(rawToken), userId, expiresAt, now]
    );

    return NextResponse.json({
      ok: true,
      token: rawToken,
      user: { id: userId, email, displayName, role, planTier, approvalStatus, permissions: {} }
    });
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "23505") {
      return NextResponse.json(
        { ok: false, error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Registration failed" },
      { status: 500 }
    );
  }
}
