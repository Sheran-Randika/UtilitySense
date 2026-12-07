import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT_DIR } from "./db.mjs";
import { startBackendServer } from "./server.mjs";

async function run() {
  const apiServer = await startBackendServer();
  const viteEntry = path.join(ROOT_DIR, "node_modules", "vite", "bin", "vite.js");
  const viteProc = spawn(process.execPath, [viteEntry], {
    cwd: ROOT_DIR,
    stdio: "inherit"
  });

  const shutdown = () => {
    apiServer.close();
    if (!viteProc.killed) viteProc.kill();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  viteProc.on("exit", (code) => {
    apiServer.close();
    process.exit(code ?? 0);
  });
}

run().catch((err) => {
  console.error("Failed to launch UtilitySense dev stack:", err);
  process.exit(1);
});
