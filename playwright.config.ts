import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${PORT}`;
const isCI = Boolean(process.env.CI);

/**
 * E2E runs against the production build (`next start`), never the dev server, so headers,
 * static rendering and bundles match what ships. Chromium (desktop + mobile) runs locally;
 * set FULL_BROWSERS=1 (CI) to add Firefox and WebKit (TESTING.md §1).
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } },
    },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
    ...(process.env.FULL_BROWSERS
      ? [
          { name: "desktop-firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "mobile-webkit", use: { ...devices["iPhone 15"] } },
        ]
      : []),
  ],
  webServer: {
    command: isCI ? `npm run start -- -p ${PORT}` : `npm run build && npm run start -- -p ${PORT}`,
    url: `${baseURL}/ne`,
    reuseExistingServer: !isCI,
    timeout: 240_000,
  },
});
