import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool, neonConfig } from "@neondatabase/serverless";

if (typeof WebSocket !== "undefined" && !neonConfig.webSocketConstructor) {
  neonConfig.webSocketConstructor = WebSocket;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

function loadEnvFiles() {
  const existing = new Set(Object.keys(process.env));
  for (const name of [".env", ".env.local"]) {
    const p = path.join(ROOT_DIR, name);
    if (!fs.existsSync(p)) continue;
    for (const raw of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim();
      if (!existing.has(key)) process.env[key] = val;
    }
  }
}

loadEnvFiles();

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("DATABASE_URL is missing. Set your Neon PostgreSQL connection string in .env.local.");
    process.exit(1);
  }

  const schemaSql = fs.readFileSync(path.join(ROOT_DIR, "src", "lib", "schema.sql"), "utf8");
  const pool = new Pool({ connectionString: url });

  try {
    await pool.query(schemaSql);
    const ver = await pool.query("SELECT version()");
    const tables = await pool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
    );
    console.log("Connected to Neon PostgreSQL:", String(ver.rows[0]?.version || "").split(",")[0]);
    console.log(
      `Verified ${tables.rows.length} tables:`,
      tables.rows.map((r) => r.table_name).join(", ")
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to initialize Neon database:", err);
  process.exit(1);
});
