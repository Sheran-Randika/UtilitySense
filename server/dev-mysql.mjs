import { spawn } from "node:child_process";
import { startApiServer } from "./index.mjs";

async function run() {
  const apiServer = await startApiServer();
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  const viteProc = spawn(npmCmd, ["run", "dev"], { stdio: "inherit", shell: process.platform === "win32" });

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
  console.error("Failed to launch full stack (MySQL + API + Vite):", err);
  process.exit(1);
});
