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
  // One worker locally (the owner's laptop froze under parallel browsers); CI keeps the default.
  workers: isCI ? undefined : 1,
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
    // Public pages make no Supabase calls yet, so E2E builds use a clearly fake local endpoint
    // unless real values are provided. (Phase 5 E2E will run against the CI Supabase stack.)
    env: {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        "sb_publishable_e2e-placeholder-not-a-key",
      // The contact page's capture (e2e/contact.spec.ts). Made up; nothing leaves this computer.
      CONTACT_API_URL: "http://127.0.0.1:54999/emails",
      CONTACT_API_KEY: "e2e-placeholder-not-a-key",
      CONTACT_FROM: "Gauruh Test <site@example.org>",
      CONTACT_TO: "author@example.org",
      // The help form is open with this; without a database behind it nothing can be stored.
      SITE_SERVER_KEY: "ab".repeat(32),
      // Made-up pages elsewhere (e2e/members.spec.ts): never opened, and never sent to a guest.
      SOCIAL_FACEBOOK_URL: "https://www.facebook.com/share/1PlaceHolder/",
      SOCIAL_X_URL: "https://x.com/placeholder_x",
      SOCIAL_WHATSAPP_URL: "https://www.whatsapp.com/channel/0000PlaceholderChannel",
      SOCIAL_INSTAGRAM_URL: "https://www.instagram.com/placeholder.ig/",
    },
  },
});
