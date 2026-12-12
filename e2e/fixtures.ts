/**
 * Playwright fixtures for Throughline's browser tests.
 *
 * Each test gets a fresh fictional user (Ada Example, America/Los_Angeles) and a browser
 * context that is already signed in: the fixture mints an Auth.js session cookie with the
 * same secret as the test server, so Google sign-in is never used. The user and everything
 * it owns are deleted after the test.
 */
import crypto from "node:crypto";
import { test as base, expect, type APIResponse, type Locator, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import type { ApiTokenScope } from "@/lib/api/scopes";
import { TestDb } from "./db";
import { E2E_EMAIL_DOMAIN, authSecret, baseUrl, e2eDatabaseUrl, sessionCookieName } from "./env";

export type E2EUser = { id: string; email: string; name: string; timeZone: string };

export type CreatedToken = { token: string; label: string; scopes: ApiTokenScope[] };

type ApiMethod = "GET" | "POST" | "PATCH" | "DELETE";
type ApiOptions = { data?: unknown; headers?: Record<string, string> };

/** Calls the app's HTTP API as an agent would: bearer token only, no browser cookies. */
export type ApiRequest = (token: string, method: ApiMethod, path: string, options?: ApiOptions) => Promise<APIResponse>;

type TestFixtures = {
  /** The signed-in fictional user for this test. Created automatically. */
  user: E2EUser;
  /** Creates an agent token through Settings, the way a person would, and returns the raw token. */
  createToken: (options?: { label?: string; scopes?: ApiTokenScope[] }) => Promise<CreatedToken>;
  apiRequest: ApiRequest;
};

type WorkerFixtures = {
  /** SQL access to the E2E database (never DATABASE_URL). */
  db: TestDb;
};

const TIME_ZONE = "America/Los_Angeles";

/** Encrypts an Auth.js v5 JWT session for the user, shaped like src/lib/auth.ts's jwt callback output. */
export async function mintSessionToken(user: E2EUser, url = baseUrl()) {
  return encode({
    salt: sessionCookieName(url),
    secret: authSecret(),
    maxAge: 60 * 60 * 24,
    // src/lib/auth.ts copies token.id into session.user.id; sub, name and email mirror what
    // Auth.js stores itself after a real sign-in.
    token: { id: user.id, sub: user.id, name: user.name, email: user.email, picture: null },
  });
}

/** The toast Sonner shows after an action, e.g. "Domain added". */
export function toast(page: Page, text: string | RegExp): Locator {
  return page.getByRole("region", { name: /^Notifications/ }).getByText(text);
}

/**
 * Creates a token in Settings > Agent access and reads the raw value from the one-time
 * notice. Leaves the page on /settings with the notice still showing.
 */
export async function createTokenInSettings(
  page: Page,
  { label = "Hermes test agent", scopes = ["life:write"] }: { label?: string; scopes?: ApiTokenScope[] } = {},
): Promise<CreatedToken> {
  await page.goto("/settings");
  const access = page.getByRole("region", { name: "Agent access" });
  await access.getByLabel("Token name").fill(label);
  // life:read is ticked by default; set every scope to exactly what was asked for.
  for (const scope of ["learning:read", "learning:write", "life:read", "life:write", "life:sensitive", "life:reviews"] as const) {
    const box = access.getByRole("checkbox", { name: scope, exact: true });
    const wanted = scopes.includes(scope);
    if ((await box.getAttribute("aria-checked")) !== String(wanted)) await box.click();
    await expect(box).toHaveAttribute("aria-checked", String(wanted));
  }
  await access.getByRole("button", { name: "Create token" }).click();
  const field = access.getByRole("textbox", { name: `New token for ${label}` });
  await expect(field).toBeVisible();
  const token = await field.inputValue();
  expect(token).toMatch(/^tl_[A-Za-z0-9_-]{20,}$/);
  return { token, label, scopes };
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  db: [
    // Playwright requires the destructuring pattern even when a fixture needs nothing.
    async ({}, provide) => {
      const db = new TestDb(e2eDatabaseUrl());
      await provide(db);
      await db.close();
    },
    { scope: "worker" },
  ],

  user: [
    async ({ db, context, baseURL }, provide, testInfo) => {
      const url = baseURL ?? baseUrl();
      const suffix = `${testInfo.workerIndex}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
      const row = await db.insert<{ id: string; email: string; name: string; timeZone: string }>("User", {
        email: `e2e-ada+${suffix}@${E2E_EMAIL_DOMAIN}`,
        name: "Ada Example",
        timeZone: TIME_ZONE,
      });
      const user: E2EUser = { id: row.id, email: row.email, name: row.name, timeZone: row.timeZone };
      const value = await mintSessionToken(user, url);
      await context.addCookies([
        {
          name: sessionCookieName(url),
          value,
          url,
          httpOnly: true,
          secure: url.startsWith("https:"),
          sameSite: "Lax",
          expires: Math.floor(Date.now() / 1000) + 60 * 60 * 24,
        },
      ]);
      await provide(user);
      await db.deleteTestUsers(E2E_EMAIL_DOMAIN, [user.id]);
    },
    { auto: true },
  ],

  createToken: async ({ page }, provide) => {
    await provide((options) => createTokenInSettings(page, options));
  },

  apiRequest: async ({ request }, provide) => {
    await provide((token, method, path, options = {}) =>
      request.fetch(path, {
        method,
        data: options.data,
        headers: { Authorization: `Bearer ${token}`, ...options.headers },
      }),
    );
  },
});

export { expect };
