import path from "node:path";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    restoreMocks: true,
    // e2e/ holds Playwright browser tests, run with `npm run test:e2e`.
    exclude: [...configDefaults.exclude, "e2e/**"],
    // The Postgres integration suites share one test database (and run migrations), so
    // run files one at a time when it is in use.
    fileParallelism: !process.env.TEST_DATABASE_URL,
    server: {
      deps: {
        // next-auth imports "next/server" without an extension, which Node's ESM resolver
        // rejects; letting Vite resolve it keeps modules that import @/lib/auth loadable.
        inline: ["next-auth"],
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});

