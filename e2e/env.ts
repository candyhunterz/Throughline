/**
 * Settings shared by playwright.config.ts, the global setup and the fixtures.
 *
 * The suite writes to a database, so it only ever runs against E2E_DATABASE_URL, and it
 * refuses to start when that is missing or names the same database as DATABASE_URL.
 */

export const DEFAULT_BASE_URL = "http://localhost:3100";

/** Every fictional user the suite creates has an email in this domain, and cleanup only touches these. */
export const E2E_EMAIL_DOMAIN = "throughline.e2e.test";

/** Used when AUTH_SECRET is not set. Only for the local test server the suite starts itself. */
export const FALLBACK_AUTH_SECRET = "throughline-e2e-only-secret-not-for-real-use-0123456789";

export function baseUrl() {
  return (process.env.E2E_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

export function authSecret() {
  return process.env.AUTH_SECRET || FALLBACK_AUTH_SECRET;
}

/** Auth.js v5 names its session cookie by protocol; the cookie name is also the JWT salt. */
export function sessionCookieName(url = baseUrl()) {
  return new URL(url).protocol === "https:" ? "__Secure-authjs.session-token" : "authjs.session-token";
}

function databaseIdentity(value: string) {
  try {
    const url = new URL(value);
    return `${url.hostname.toLowerCase()}:${url.port || "5432"}/${decodeURIComponent(url.pathname.replace(/^\//, ""))}`;
  } catch {
    return value.trim();
  }
}

let checked: string | null = null;

/**
 * The database the suite may write to. Throws when E2E_DATABASE_URL is missing or points at
 * the same database as DATABASE_URL (same string, or same host, port and database name).
 * The result is checked once per process.
 */
export function e2eDatabaseUrl(): string {
  if (checked) return checked;
  const e2e = process.env.E2E_DATABASE_URL?.trim();
  if (!e2e) {
    throw new Error(
      "E2E_DATABASE_URL is not set. The browser tests create and delete data, so they only run against a disposable " +
        "Postgres database named in E2E_DATABASE_URL. See docs/TESTING.md.",
    );
  }
  const main = process.env.DATABASE_URL?.trim();
  if (main && (main === e2e || databaseIdentity(main) === databaseIdentity(e2e))) {
    throw new Error(
      "E2E_DATABASE_URL points at the same database as DATABASE_URL. Refusing to run: use a separate, disposable database.",
    );
  }
  checked = e2e;
  return e2e;
}
