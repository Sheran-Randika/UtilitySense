import crypto from "node:crypto";
import type { Pool } from "@neondatabase/serverless";
import { hashToken } from "@/lib/auth";
import { sendVerificationEmail } from "@/lib/mailer";

const VERIFICATION_TTL_MS = 30 * 60 * 1000;

export function hashVerificationCode(email: string, code: string): string {
  return hashToken(`${email.trim().toLowerCase()}:${code.trim()}`);
}

export async function issueAndSendVerificationChallenge(params: {
  pool: Pool;
  userId: string;
  email: string;
  displayName: string;
  baseUrl: string;
}): Promise<{
  emailSent: boolean;
  expiresAt: string;
  error?: string;
}> {
  const { pool, userId, email, displayName, baseUrl } = params;
  const cleanEmail = email.trim().toLowerCase();
  const code = crypto.randomInt(100000, 1000000).toString();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + VERIFICATION_TTL_MS).toISOString();
  const challengeId = `ev_${crypto.randomUUID()}`;

  await pool.query(
    `UPDATE email_verification_tokens
     SET used_at = $1
     WHERE user_id = $2 AND used_at IS NULL`,
    [nowIso, userId]
  );

  await pool.query(
    `INSERT INTO email_verification_tokens (id, user_id, email, code_hash, token_hash, expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      challengeId,
      userId,
      cleanEmail,
      hashVerificationCode(cleanEmail, code),
      hashToken(rawToken),
      expiresAt,
      nowIso
    ]
  );

  const verifyUrl = `${baseUrl}/verify-email?email=${encodeURIComponent(cleanEmail)}&token=${encodeURIComponent(rawToken)}`;
  const sendRes = await sendVerificationEmail({
    to: cleanEmail,
    displayName,
    code,
    verifyUrl
  });

  return {
    emailSent: sendRes.ok,
    expiresAt,
    error: sendRes.error
  };
}
