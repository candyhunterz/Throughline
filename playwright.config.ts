import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";
import { DEFAULT_BASE_URL, authSecret, baseUrl, e2eDatabaseUrl } from "./e2e/env";

/**
 * Browser end-to-end tests. See docs/TESTING.md ("Browser end-to-end tests").
 *
 * - The suite only ever writes to E2E_DATABASE_URL and refuses to run without it, or when it
 *   names the same database as DATABASE_URL.
 * - Without E2E_BASE_URL it builds the app and starts it on port 3100 with DATABASE_URL set
 *   to E2E_DATABASE_URL. With E2E_BASE_URL it uses that server as it is: that server must
 *   use E2E_DATABASE_URL and the same AUTH_SECRET.
 */

// Lets E2E_DATABASE_URL live in .env next to DATABASE_URL. Never overrides variables already set.
loadEnv({ quiet: true });

// Listing tests touches no database, so `playwright test --list` works without one.
const listing = process.argv.includes("--list");
const databaseUrl = listing ? (process.env.E2E_DATABASE_URL ?? "") : e2eDatabaseUrl();

// The fixtures mint session cookies with this secret, so the server must use the same one.
process.env.AUTH_SECRET = authSecret();

const externalServer = Boolean(process.env.E2E_BASE_URL);
const url = baseUrl();

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: url,
    locale: "en-US",
    timezoneId: "America/Los_Angeles",
    screenshot: "on",
    trace: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /screenshots\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      testIgnore: /screenshots\.spec\.ts/,
      grep: /@smoke/,
      use: { ...devices["Pixel 7"] },
    },
    {
      // Saves full-page screenshots to e2e/screenshots/. Run alone with npm run test:e2e:screenshots.
      name: "screenshots",
      testMatch: /screenshots\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: externalServer
    ? undefined
    : {
        command: "npm run build && npx next start -p 3100",
        url: `${DEFAULT_BASE_URL}/login`,
        // Never attach to a server that is already running: it might be using a real database.
        reuseExistingServer: false,
        timeout: 10 * 60_000,
        stdout: "pipe",
        stderr: "pipe",
        env: {
          DATABASE_URL: databaseUrl,
          AUTH_SECRET: authSecret(),
          AUTH_TRUST_HOST: "true",
          // Pins Auth.js to this origin, so a production AUTH_URL in .env cannot switch it to
          // https cookies that the tests' http cookie would not match.
          AUTH_URL: DEFAULT_BASE_URL,
        },
      },
});
