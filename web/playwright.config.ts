import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against the full Docker Compose stack (nginx proxy, web,
// two API copies, PostgreSQL with the local seed): `docker compose up --build -d`
// from the repo root, then `npm run test:e2e`. Point PLAYWRIGHT_BASE_URL elsewhere
// only for a throwaway environment; the tests write real submissions.
export default defineConfig({
  testDir: "./e2e",
  // One game at a time: the tests share one database.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:8080",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
