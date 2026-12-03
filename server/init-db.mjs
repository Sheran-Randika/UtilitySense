import { closeMysqlPool, ensureDatabaseAndSchema, getMysqlConfig, getMysqlPool } from "./mysqlClient.mjs";
import { ensureLocalMysqlRunning } from "./start-mysql.mjs";

async function main() {
  const detached = process.argv.includes("--detach-mysql");
  await ensureLocalMysqlRunning({ detached });
  await ensureDatabaseAndSchema();
  const pool = getMysqlPool();
  const cfg = getMysqlConfig();

  const [verRows] = await pool.query("SELECT VERSION() AS version");
  const [tableRows] = await pool.query(
    "SELECT TABLE_NAME AS tableName FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME",
    [cfg.database]
  );

  console.log(`Connected to MySQL ${verRows[0].version} (${cfg.host}:${cfg.port}/${cfg.database})`);
  console.log(`Verified ${tableRows.length} tables:`, tableRows.map((r) => r.tableName).join(", "));
  await closeMysqlPool();
}

main().catch(async (err) => {
  console.error("Failed to initialize UtilitySense MySQL database:", err);
  await closeMysqlPool();
  process.exit(1);
});
