import { defineConfig, devices } from "@playwright/test";

/**
 * Signed-in admin flows against the LOCAL Supabase stack (CI only: .github/workflows/
 * admin-auth.yml). Never point this at a hosted project. One worker: the tests share one test
 * administrator and run in order. Everything runs in Chromium; Phase 5's reader journeys
 * (3: accounts, 6: comments and moderation) also run in WebKit and Firefox (Phase 5 AC), after
 * Chromium, whose publishing tests leave the placeholder works they use. Ordered by the project
 * list (one worker), not by `dependencies`: a failure in a dependency would skip them entirely.
 */
const READER_JOURNEYS = /reader-(account|moderation)\.spec\.ts$/;
const PORT = Number(process.env.E2E_PORT ?? 3200);

export default defineConfig({
  testDir: "./e2e-auth",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 90_000,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      testMatch: READER_JOURNEYS,
    },
    {
      name: "firefox",
      // E2E_HEADED (CI diagnostic, under xvfb): headed Firefox renders through a real window,
      // not the headless software compositor that failed in CI (Phase 5 review, finding 7).
      use: { ...devices["Desktop Firefox"], headless: !process.env.E2E_HEADED },
      testMatch: READER_JOURNEYS,
    },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/admin/login`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
