import { defineConfig, devices } from "@playwright/test";

/**
 * The investigation with an ordinary Firefox (e2e-firefox/, .github/workflows/released-firefox.yml):
 * not Playwright's own build, but the file Mozilla publishes, driven through WebDriver BiDi.
 * RELEASED_FIREFOX is its program. No colour scheme is simulated unless a journey says so.
 */
const PORT = Number(process.env.E2E_PORT ?? 3200);
const executablePath = process.env.RELEASED_FIREFOX;
if (!executablePath) throw new Error("RELEASED_FIREFOX is not set");
const desktop = { ...devices["Desktop Firefox"], defaultBrowserType: undefined };

export default defineConfig({
  testDir: "./e2e-firefox",
  outputDir: "./test-results-released-firefox/tests",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  // Never more than once: a crash that comes only sometimes is a crash.
  retries: 0,
  timeout: 15 * 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],
  use: {
    ...desktop,
    // Its own name, not the test build's.
    userAgent: undefined,
    browserName: "firefox",
    channel: "moz-firefox",
    launchOptions: { executablePath },
    colorScheme: null,
    baseURL: `http://127.0.0.1:${PORT}`,
    actionTimeout: 15_000,
    trace: "off",
    screenshot: "off",
  },
  projects: [{ name: "released-firefox" }],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/en/help`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
