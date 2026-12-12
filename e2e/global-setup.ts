import { execFileSync } from "node:child_process";
import { TestDb } from "./db";
import { E2E_EMAIL_DOMAIN, e2eDatabaseUrl } from "./env";

/**
 * Brings the disposable E2E database up to date and clears fictional users left behind by an
 * interrupted run. Never touches DATABASE_URL: migrations run with DATABASE_URL replaced by
 * E2E_DATABASE_URL for the child process only.
 */
export default async function globalSetup() {
  const databaseUrl = e2eDatabaseUrl();

  execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "inherit",
    // npx.cmd needs a shell on Windows.
    shell: process.platform === "win32",
  });

  const db = new TestDb(databaseUrl);
  try {
    const removed = await db.deleteTestUsers(E2E_EMAIL_DOMAIN);
    if (removed) console.log(`[e2e] Removed ${removed} fictional user(s) left from an earlier run.`);
  } finally {
    await db.close();
  }
}
