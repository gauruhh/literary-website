import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Admin area without a real Supabase project (ST-08, ST-14, OI-06). The signed-in flows
 * (sign-in, TOTP enrolment and step-up, token claims, revocation) run against the local
 * Supabase stack in CI: e2e-auth/ and .github/workflows/admin-auth.yml.
 */

const base64url = (value: string) => Buffer.from(value).toString("base64url");

/** A session cookie whose token claims admin + aal2 but is not signed by Supabase. */
function forgedSessionCookie(): string {
  const header = base64url(JSON.stringify({ alg: "none", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      sub: "11111111-1111-4111-8111-111111111111",
      role: "authenticated",
      aal: "aal2",
      user_role: "admin",
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  );
  const session = {
    access_token: `${header}.${payload}.`,
    refresh_token: "forged",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: "11111111-1111-4111-8111-111111111111" },
  };
  return `sb-127-auth-token=base64-${base64url(JSON.stringify(session))}`;
}

test.describe("admin gate (ST-08)", () => {
  for (const path of [
    "/admin",
    "/admin/mfa",
    "/admin/works",
    "/admin/works/new",
    "/admin/works/11111111-1111-4111-8111-111111111111",
  ]) {
    test(`${path} redirects a signed-out visitor to sign-in`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(303);
      expect(new URL(response.headers().location!, "http://x").pathname).toBe("/admin/login");
      expect(response.headers()["cache-control"]).toContain("no-store");
    });
  }

  test("a forged admin token is not accepted", async ({ request }) => {
    const response = await request.get("/admin", {
      maxRedirects: 0,
      headers: { cookie: forgedSessionCookie() },
    });
    expect(response.status()).toBe(303);
    expect(new URL(response.headers().location!, "http://x").pathname).toBe("/admin/login");
  });

  test("the admin area is not localised", async ({ request }) => {
    const response = await request.get("/admin/login", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect((await request.get("/ne/admin", { maxRedirects: 0 })).status()).toBe(404);
  });
});

test.describe("admin sign-in page", () => {
  test("sends a strict per-request nonce CSP, no caching and no indexing (ST-14)", async ({
    request,
  }) => {
    const first = await request.get("/admin/login");
    const second = await request.get("/admin/login");
    const csp = first.headers()["content-security-policy"]!;
    const scripts = csp.split("; ").find((d) => d.startsWith("script-src "))!;

    expect(scripts).toMatch(/'nonce-[A-Za-z0-9+/=]{20,}'/);
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(second.headers()["content-security-policy"]).not.toBe(csp); // fresh nonce
    expect(first.headers()["cache-control"]).toContain("no-store");
    expect(first.headers()["x-robots-tag"]).toContain("noindex");
    expect(first.headers()["x-frame-options"]).toBe("DENY");
    expect(first.headers()["x-content-type-options"]).toBe("nosniff");
  });

  test("runs its scripts under the strict policy, in English, without CSP violations", async ({
    page,
  }) => {
    const violations: string[] = [];
    page.on("console", (message) => {
      if (/content security policy/i.test(message.text())) violations.push(message.text());
    });

    await page.goto("/admin/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    // Hydration proves the nonce reached Next.js's scripts.
    await expect(page.locator("form[data-ready]")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("link", { name: /sign up|register|create account/i })).toHaveCount(
      0,
    );
    expect(violations).toEqual([]);
  });

  test("carries the site's name, the owner's smiley and the owner's favicon", async ({ page }) => {
    await page.goto("/admin/login");
    await expect(page).toHaveTitle(/^(.+ · )?Author studio · Gauruh$/);
    const logo = page.getByRole("link", { name: "Author studio" }).locator("img");
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute("src", /smiley/);
    // Loaded under the strict policy, and not stretched.
    const size = await logo.evaluate((img: HTMLImageElement) => ({
      natural: img.naturalWidth,
      box: [img.offsetWidth, img.offsetHeight],
    }));
    expect(size.natural).toBeGreaterThan(0);
    expect(size.box[0]).toBe(size.box[1]);
    const icons = await page
      .locator('head link[rel="icon"]')
      .evaluateAll((all) => all.map((link) => link.getAttribute("href")!));
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) expect(icon).toMatch(/^\/favicon\.ico/);
  });

  test("a failed sign-in shows a generic message and reveals nothing else", async ({ page }) => {
    // This environment has no reachable Supabase, so Auth cannot confirm anything.
    await page.goto("/admin/login");
    await expect(page.locator("form[data-ready]")).toBeVisible();
    await page.getByLabel("Email address").fill("someone@example.org");
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toHaveText(/^Sign-in failed\. Check your email and password/);
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.locator("body")).not.toContainText(/fetch|ECONN|stack|Error:/);
  });

  test("has no serious accessibility violations", async ({ page }) => {
    await page.goto("/admin/login");
    await expect(page.locator("form[data-ready]")).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serious.map((v) => v.id)).toEqual([]);
  });
});

test.describe("public pages after the proxy matcher fix", () => {
  test("keep the static policy and set no cookies, so they stay cacheable", async ({ request }) => {
    for (const path of ["/ne", "/en/poetry", "/ne/manga"]) {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      expect(response.headers()["set-cookie"]).toBeUndefined();
      expect(response.headers()["content-security-policy"]).toContain("'unsafe-inline'");
      expect(response.headers()["content-security-policy"]).not.toContain("'nonce-");
    }
  });
});
