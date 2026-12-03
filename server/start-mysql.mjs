import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { ROOT_DIR, ensureDatabaseAndSchema, getMysqlConfig } from "./mysqlClient.mjs";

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

export async function ensureLocalMysqlRunning({ detached = false } = {}) {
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

  console.log(`[MySQL] Starting local MySQL server on ${cfg.host}:${cfg.port} (datadir: ./mysql-data)...`);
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

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isCli) {
  const detached = process.argv.includes("--detach");
  ensureLocalMysqlRunning({ detached })
    .then((res) => {
      console.log(`[MySQL] Ready at ${res.host}:${res.port} (database: utilitysense)`);
      if (detached || !res.startedByScript) {
        process.exit(0);
      }
    })
    .catch((err) => {
      console.error("[MySQL] Failed:", err);
      process.exit(1);
    });
}
