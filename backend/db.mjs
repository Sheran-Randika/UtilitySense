import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, "..");

/** Load .env and .env.local (with .env.local taking priority over .env). */
export function loadEnvFile() {
  const preExistingKeys = new Set(Object.keys(process.env));
  for (const fileName of [".env", ".env.local"]) {
    const envPath = path.join(ROOT_DIR, fileName);
    if (!fs.existsSync(envPath)) continue;
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!preExistingKeys.has(key)) {
        process.env[key] = val;
      }
    }
  }
}

loadEnvFile();

export function getMysqlConfig() {
  return {
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "utilitysense"
  };
}

let pool = null;

export function getMysqlPool() {
  if (!pool) {
    const cfg = getMysqlConfig();
    pool = mysql.createPool({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      waitForConnections: true,
      connectionLimit: 10,
      multipleStatements: true
    });
  }
  return pool;
}

export async function closeMysqlPool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export async function ensureDatabaseAndSchema() {
  const cfg = getMysqlConfig();
  const schemaPath = path.join(__dirname, "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");

  const bootstrapConn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    multipleStatements: true
  });

  try {
    await bootstrapConn.query(schemaSql);
  } finally {
    await bootstrapConn.end();
  }
}

function isPortOpen(host, port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let done = false;
    const finish = (open) => {
      if (!done) {
        done = true;
        socket.destroy();
        resolve(open);
      }
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(port, host);
  });
}

function findMysqldBinary() {
  if (process.env.MYSQLD_PATH && fs.existsSync(process.env.MYSQLD_PATH)) {
    return process.env.MYSQLD_PATH;
  }
  const wampBase = "C:\\wamp64\\bin\\mysql";
  if (fs.existsSync(wampBase)) {
    const dirs = fs.readdirSync(wampBase).filter((d) => d.startsWith("mysql")).sort().reverse();
    for (const d of dirs) {
      const candidate = path.join(wampBase, d, "bin", "mysqld.exe");
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  const probe = spawnSync(process.platform === "win32" ? "where" : "which", ["mysqld"], {
    encoding: "utf8"
  });
  if (probe.status === 0 && probe.stdout.trim()) {
    return probe.stdout.trim().split(/\r?\n/)[0];
  }
  return null;
}

export async function ensureLocalMysqlRunning({ detached = true } = {}) {
  const cfg = getMysqlConfig();
  if (await isPortOpen(cfg.host, cfg.port)) {
    await ensureDatabaseAndSchema();
    return { startedByScript: false, host: cfg.host, port: cfg.port };
  }

  const mysqld = findMysqldBinary();
  if (!mysqld) {
    throw new Error(
      `MySQL is not listening on ${cfg.host}:${cfg.port} and mysqld binary was not found. Start WAMP/MySQL or set MYSQLD_PATH.`
    );
  }

  const basedir = path.resolve(path.dirname(mysqld), "..");
  const datadir = path.join(ROOT_DIR, "mysql-data");

  if (!fs.existsSync(datadir) || !fs.existsSync(path.join(datadir, "mysql"))) {
    fs.mkdirSync(datadir, { recursive: true });
    console.log(`[MySQL] Initializing data directory at ${datadir}...`);
    const init = spawnSync(
      mysqld,
      ["--initialize-insecure", `--datadir=${datadir}`, `--basedir=${basedir}`],
      { stdio: "inherit" }
    );
    if (init.status !== 0) {
      throw new Error(`mysqld --initialize-insecure failed with exit code ${init.status}`);
    }
  }

  console.log(`[MySQL] Starting local MySQL server on ${cfg.host}:${cfg.port}...`);
  const logOut = fs.openSync(path.join(datadir, "mysqld-server.log"), "a");
  const child = spawn(
    mysqld,
    [
      `--basedir=${basedir}`,
      `--datadir=${datadir}`,
      `--port=${cfg.port}`,
      "--bind-address=127.0.0.1"
    ],
    {
      detached,
      stdio: detached ? ["ignore", logOut, logOut] : "inherit",
      windowsHide: true
    }
  );
  if (detached) child.unref();

  for (let i = 0; i < 40; i++) {
    if (await isPortOpen(cfg.host, cfg.port, 500)) {
      await ensureDatabaseAndSchema();
      return { startedByScript: true, pid: child.pid, host: cfg.host, port: cfg.port };
    }
    await new Promise((r) => setTimeout(r, 350));
  }

  throw new Error(`Timed out waiting for MySQL on ${cfg.host}:${cfg.port}`);
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCli && process.argv.includes("--init")) {
  ensureLocalMysqlRunning({ detached: true })
    .then(async () => {
      const dbPool = getMysqlPool();
      const cfg = getMysqlConfig();
      const [verRows] = await dbPool.query("SELECT VERSION() AS version");
      const [tableRows] = await dbPool.query(
        "SELECT TABLE_NAME AS tableName FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME",
        [cfg.database]
      );
      console.log(`Connected to MySQL ${verRows[0].version} (${cfg.host}:${cfg.port}/${cfg.database})`);
      console.log(`Verified ${tableRows.length} tables:`, tableRows.map((r) => r.tableName).join(", "));
      await closeMysqlPool();
    })
    .catch(async (err) => {
      console.error("Failed to initialize MySQL database:", err);
      await closeMysqlPool();
      process.exit(1);
    });
}
