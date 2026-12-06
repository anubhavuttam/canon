import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// End-to-end tests: a real browser against the real web app and API, on a throwaway database.
// Other ports and another build folder than `pnpm dev` (3000/4000, .next), so both can run at once.
const API_PORT = 4100;
const WEB_PORT = 3100;
const repoRoot = path.resolve(__dirname, "../..");

export default defineConfig({
  testDir: "e2e",
  // The tests share one database and one seeded catalogue.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // Criterion 17: the core loop on a phone-sized screen, for iPhone testers (Chromium with an iPhone's size).
    { name: "mobile", testMatch: "core-loop.spec.ts", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: [
    {
      // Wipes and seeds .data/pglite-e2e, then starts the API on it.
      command: "node e2e/reset-db.mjs && pnpm --filter @canon/db seed && pnpm --filter @canon/api start",
      url: `http://localhost:${API_PORT}/health`,
      env: {
        // Empty wins over a DATABASE_URL in .env, so the tests never touch a shared database.
        DATABASE_URL: "",
        PGLITE_DIR: path.join(repoRoot, ".data", "pglite-e2e"),
        API_PORT: String(API_PORT),
        BETTER_AUTH_URL: `http://localhost:${WEB_PORT}`,
        NODE_ENV: "development",
        RESEND_API_KEY: "",
        GOOGLE_CLIENT_ID: "",
      },
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "ignore",
    },
    {
      // restore-next-env undoes the build folder name that next build writes into next-env.d.ts.
      command: `pnpm exec next build && node e2e/restore-next-env.mjs && pnpm exec next start -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      env: {
        API_URL: `http://localhost:${API_PORT}`,
        NEXT_PUBLIC_API_URL: `http://localhost:${API_PORT}`,
        NEXT_DIST_DIR: ".next-e2e",
      },
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
});
