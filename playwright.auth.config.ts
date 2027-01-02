import { defineConfig, devices } from "@playwright/test";
import { ANSWERED } from "./e2e-auth/answered";
import { PLACE_PORT, placeEnv } from "./e2e-auth/recovery-place";

/**
 * Signed-in admin flows against the LOCAL Supabase stack (CI only: .github/workflows/
 * admin-auth.yml). Never point this at a hosted project. One worker: the tests share one test
 * administrator and run in order. Everything runs in Chromium; Phase 5's reader journeys
 * (3: accounts, 6: comments and moderation), the protected-work journeys (C7, added in the
 * Phase 5 close-out), basic search (FR-22) and the analytics beacon (Phase 6) also run in WebKit
 * and Firefox, after Chromium, as do the order of comments (newest first, 2026-12-17) and the
 * manga reader's layouts (P7-6 A, own fabricated work) and covers (COVER-01 to COVER-03),
 * and the journeys of 2026-12-28 (community, help-requests, zy-terms),
 * whose publishing tests leave the placeholder works the reader journeys use (the C7, search and
 * analytics specs create their own works each run).
 * Ordered by the project list (one worker), not by `dependencies`: a failure in a dependency
 * would skip them entirely. In CI, Firefox runs in its own job (admin-auth.yml, owner
 * 2026-12-13): there Chromium first runs only admin-auth.spec.ts (enrolment) and
 * publishing.spec.ts (published works), as a separate, separately reported step.
 */
const READER_JOURNEYS =
  /(account-(pages|deletion)|age-declaration|reader-(account|moderation)|reading-navigation|manga-layouts|comments-order|community|engagement|help-requests|members|covers|recovery-notes|protected-(journeys|works)|search|analytics|zy-terms)\.spec\.ts$/;
/** The original failing steps of open Firefox findings 7 and 13: they fail while Firefox crashes. */
const FIREFOX_DIAGNOSTICS = /firefox-diagnostics\.spec\.ts$/;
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
    storageState: ANSWERED,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: FIREFOX_DIAGNOSTICS,
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      testMatch: READER_JOURNEYS,
    },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
      testMatch: [READER_JOURNEYS, FIREFOX_DIAGNOSTICS],
    },
  ],
  webServer: [
    {
      // The private place for the copies of deletions, played on this computer (RECOVER-03).
      command: "node e2e-auth/recovery-place-server.mjs",
      url: `http://127.0.0.1:${PLACE_PORT + 1}/up`,
      reuseExistingServer: false,
      env: { PLACE_PORT: String(PLACE_PORT) },
    },
    {
      // In CI the server's own output goes to a file for the Phase 6 log review (ST-16): it is
      // searched for the accuracy run's simulated addresses and user agent afterwards.
      command: process.env.E2E_SERVER_LOG
        ? `npm run start -- -p ${PORT} >> ${process.env.E2E_SERVER_LOG} 2>&1`
        : `npm run start -- -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}/admin/login`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: placeEnv,
    },
  ],
});
