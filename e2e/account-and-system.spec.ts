import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/*
 * P7-6 C and P7-7 A, as far as they need no database: the account forms as anyone finds them, the
 * page that is not there, and being offline. Accounts themselves are exercised in e2e-auth/.
 */

const PAGES = ["sign-in", "sign-up", "forgot-password"] as const;
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const WORK = (locale: string) => `/${locale}/works/placeholder-work/c-2`;

const form = (page: Page) => page.locator("form[data-ready]").filter({ visible: true });
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function axe(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("OI-S8: the account forms are there and can be sent", async ({ page }) => {
    for (const locale of ["ne", "en"]) {
      for (const name of PAGES) {
        await page.goto(`/${locale}/account/${name}`);
        await expect(page.locator('main input[name="email"]'), `${locale} ${name}`).toBeVisible();
        await expect(page.locator("main button[type=submit]").first()).toBeVisible();
        await expect(page.locator("main form").first()).toHaveAttribute("method", /post/i);
      }
    }
  });
});

test("a wrong account address says so instead of staying blank", async ({ page }) => {
  for (const locale of ["ne", "en"]) {
    await page.goto(`/${locale}/account/no-such-page`);
    await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toBeVisible();
    await expect(page.locator("main a").filter({ visible: true }).first()).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  }
});

test("OI-S9: the language switch keeps the work or chapter, and nothing else", async ({ page }) => {
  for (const name of PAGES) {
    await page.goto(`/ne/account/${name}?next=${encodeURIComponent(WORK("ne"))}`);
    await form(page).waitFor();
    await page.locator('header a[hreflang="en"]').click();
    await expect(page).toHaveURL(new RegExp(`/en/account/${name}`));
    await expect(form(page).locator('input[name="next"]'), name).toHaveValue(WORK("en"));
  }
  await page.goto(`/ne/account/sign-in?next=${encodeURIComponent("//evil.example/ne/works/x")}`);
  await page.locator('header a[hreflang="en"]').click();
  await expect(page).toHaveURL(/\/en\/account\/sign-in$/);
  await expect(form(page)).toBeVisible();
  await expect(form(page).locator('input[name="next"]')).toHaveCount(0);
});

test("offline: said beside the form, nothing typed is lost, and said when it is back", async ({
  page,
  context,
}) => {
  await page.goto("/en/account/sign-in");
  const email = form(page).locator('input[name="email"]');
  const password = form(page).locator('input[name="password"]');
  await email.fill("placeholder@example.com");
  await password.fill("Placeholder-Pass-123");
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/account/")) sent.push("post");
  });
  await context.setOffline(true);
  await form(page).locator('button[type="submit"]').click();
  const message = page.getByTestId("account-message").filter({ visible: true });
  await expect(message).toHaveText(/You are offline/);
  await expect(email).toHaveValue("placeholder@example.com");
  await expect(password).toHaveValue("Placeholder-Pass-123");
  expect(sent).toEqual([]);
  await context.setOffline(false);
  await expect(message).toHaveText(/connected again/);
});

test("the password can be shown, and the rules are marked while typing", async ({ page }) => {
  await page.goto("/en/account/sign-up");
  const password = form(page).locator('input[name="password"]');
  const show = form(page).getByRole("button", { name: "Show the password" });
  await password.fill("short");
  await expect(password).toHaveAttribute("type", "password");
  await show.click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("short");
  await expect(form(page).locator(".password-rules [data-met]")).toHaveCount(0);
  await password.fill("Placeholder1234");
  await expect(form(page).locator(".password-rules [data-met]")).toHaveCount(3);
});

test("the page that is not there: said in the page's language, with two ways on", async ({
  page,
}) => {
  for (const [locale, title, home, search] of [
    ["en", "Page not found", "Go to homepage", "Search the site"],
    ["ne", "पृष्ठ फेला परेन", "गृहपृष्ठमा जानुहोस्", "साइटमा खोज्नुहोस्"],
  ] as const) {
    const response = await page.goto(`/${locale}/no-such-placeholder`);
    expect(response?.status()).toBe(404);
    const missing = page.getByTestId("not-found");
    await expect(missing.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(missing.getByRole("link", { name: home })).toHaveAttribute("href", `/${locale}`);
    await expect(missing.getByRole("link", { name: search })).toHaveAttribute(
      "href",
      `/${locale}/search`,
    );
    await expect(page.getByTestId("theme-toggle")).toHaveAttribute("data-ready", "");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      await axe(page);
    }
  }
  // An address without a language: the plain page, which must stand on its own.
  await page.goto("/xx/no-such-placeholder");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await axe(page);
});

test("account forms and the missing page fit every width", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-chromium", "viewport set explicitly");
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of [
      "/ne/account/sign-in",
      "/en/account/sign-up",
      "/ne/account/forgot-password",
      "/en/no-such-placeholder",
    ]) {
      await page.goto(path);
      await expect(page.locator("main h1")).toBeVisible();
      expect(await overflow(page), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});
