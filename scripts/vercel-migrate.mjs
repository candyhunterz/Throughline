#!/usr/bin/env node
// Applies pending Prisma migrations during a Vercel production build, and only
// when the database's migration history shows it is safe to do so.
//
// - Runs only when VERCEL_ENV is "production". Preview builds, local builds and
//   CI skip it, so a pull request's preview never migrates the live database.
// - Uses DIRECT_DATABASE_URL when set (for hosts whose DATABASE_URL goes through
//   a connection pooler), otherwise DATABASE_URL.
// - Before changing anything it reads _prisma_migrations and stops the build
//   (exit 1) when the table is missing (a database built with `prisma db push`
//   needs baselining first, see docs/DEPLOYMENT.md), when a migration is
//   recorded as failed, or when a pending migration is older than the newest
//   applied one (history out of step). A stopped build leaves the current
//   deployment live and the database untouched.
// - Never prints the connection string or any row data.

import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const log = (message) => console.log(`[migrate] ${message}`);
const stop = (message) => {
  console.error(`[migrate] Stopped before changing the database: ${message}`);
  process.exit(1);
};

// On Vercel but unable to tell which environment: stop rather than skip, so a
// production build can never go live without its migrations.
const onVercel = Boolean(process.env.VERCEL) || process.cwd().startsWith("/vercel/");
if (onVercel && !process.env.VERCEL_ENV) {
  stop("running on Vercel but VERCEL_ENV is not set; enable system environment variables for the project.");
}

if (process.env.VERCEL_ENV !== "production") {
  log(`Skipped (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}); only production builds migrate.`);
  process.exit(0);
}

const url = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;
if (!url) stop("neither DIRECT_DATABASE_URL nor DATABASE_URL is set.");

const migrationsDir = join(root, "prisma", "migrations");
const local = readdirSync(migrationsDir)
  .filter((name) => statSync(join(migrationsDir, name)).isDirectory())
  .sort();

const client = new pg.Client({ connectionString: url });
let rows;
try {
  await client.connect();
  const table = await client.query(
    "SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS present",
  );
  if (!table.rows[0].present) {
    stop("the database has no _prisma_migrations table. Baseline it first (docs/DEPLOYMENT.md).");
  }
  ({ rows } = await client.query(
    "SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations",
  ));
} catch (error) {
  stop(`could not read the migration history (${error.code ?? error.name}).`);
} finally {
  await client.end().catch(() => {});
}

const failed = rows.filter((row) => !row.finished_at && !row.rolled_back_at);
if (failed.length) {
  stop(`migration(s) recorded as failed: ${failed.map((r) => r.migration_name).join(", ")}.`);
}

const applied = new Set(
  rows.filter((row) => row.finished_at && !row.rolled_back_at).map((row) => row.migration_name),
);
const pending = local.filter((name) => !applied.has(name));
const newestApplied = local.filter((name) => applied.has(name)).at(-1);

if (!pending.length) {
  log("Database is up to date; nothing to apply.");
  process.exit(0);
}
if (newestApplied) {
  const outOfStep = pending.filter((name) => name < newestApplied);
  if (outOfStep.length) {
    stop(
      `pending migration(s) older than the newest applied one (${newestApplied}): ${outOfStep.join(", ")}. Reconcile the history by hand.`,
    );
  }
}

log(`Applying ${pending.length} migration(s): ${pending.join(", ")}`);
const prismaBin = join(root, "node_modules", ".bin", process.platform === "win32" ? "prisma.cmd" : "prisma");
try {
  execFileSync(prismaBin, ["migrate", "deploy"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
} catch {
  console.error("[migrate] prisma migrate deploy failed; the build stops and the current deployment stays live.");
  process.exit(1);
}
log("Migrations applied.");
