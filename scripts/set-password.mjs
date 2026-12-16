/**
 * Set a new password for one account and sign it out of every device.
 *
 * Usage (prompts for the new password without echoing it):
 *   node scripts/set-password.mjs superadmin@utilitysense.lk
 *
 * Reads DATABASE_URL from the environment or .env.local. Uses the same scrypt hashing as the app.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { Pool, neonConfig } from "@neondatabase/serverless";

if (typeof WebSocket !== "undefined" && !neonConfig.webSocketConstructor) {
  neonConfig.webSocketConstructor = WebSocket;
}

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFile(fileName) {
  const filePath = path.join(ROOT_DIR, fileName);
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

function promptHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (str) => {
      if (str.includes(question)) rl.output.write(str);
      else rl.output.write("*");
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const email = String(process.argv[2] ?? "").trim().toLowerCase();
if (!email.includes("@")) {
  console.error("Usage: node scripts/set-password.mjs <account-email>");
  process.exit(1);
}
const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("DATABASE_URL is not set (environment or .env.local).");
  process.exit(1);
}

const password = await promptHidden(`New password for ${email}: `);
const confirm = await promptHidden("Repeat the new password: ");
if (password !== confirm) {
  console.error("Passwords do not match. Nothing changed.");
  process.exit(1);
}
if (password.length < 14) {
  console.error("Use at least 14 characters. Nothing changed.");
  process.exit(1);
}

const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(password, salt, 64).toString("hex");
const pool = new Pool({ connectionString: url });
try {
  const now = new Date().toISOString();
  const res = await pool.query(
    "UPDATE users SET password_hash = $1, password_salt = $2, updated_at = $3 WHERE email = $4 RETURNING id",
    [hash, salt, now, email]
  );
  if (res.rowCount === 0) {
    console.error(`No account found for ${email}. Nothing changed.`);
    process.exitCode = 1;
  } else {
    const sessions = await pool.query("DELETE FROM user_sessions WHERE user_id = $1", [res.rows[0].id]);
    console.log(`Password updated for ${email}. Signed out of ${sessions.rowCount ?? 0} session(s).`);
  }
} finally {
  await pool.end();
}
