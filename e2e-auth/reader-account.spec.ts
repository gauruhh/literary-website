import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { accessTokenFromCookies, decodeJwt, env } from "./support";

/*
 * Phase 5 C1: reader accounts against the LOCAL Supabase stack, with real emails caught by
 * Mailpit (supabase/config.jsonc → local_smtp). Fabricated addresses at example.com only.
 * Journey 3 (first half): sign up → confirm by email → account → sign out → sign in →
 * forgotten password → reset by email → sign in with the new password.
 */

test.describe.configure({ mode: "serial" });

const MAILPIT = "http://127.0.0.1:54324";
const stamp = Date.now();
const reader = {
  email: `e2e-reader-${stamp}@example.com`,
  password: `Placeholder${stamp % 1000}Aa`,
  newPassword: `Changed${stamp % 1000}Bb12`,
  name: "Placeholder reader (fabricated)",
};

type MailSummary = { ID: string; Created: string; To: { Address: string }[] };

/** The newest email to `address` that arrived after `since`, waiting for it if needed. */
async function emailLink(address: string, since: number, type: "signup" | "recovery") {
  let link: string | null = null;
  await expect
    .poll(
      async () => {
        const search = await fetch(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`,
        );
        if (!search.ok) return null;
        const { messages } = (await search.json()) as { messages: MailSummary[] };
        const fresh = messages.filter((message) => Date.parse(message.Created) >= since - 1000);
        for (const message of fresh) {
          const body = (await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()) as {
            HTML: string;
          };
          const href = /href="([^"]*\/auth\/confirm\?[^"]*)"/.exec(body.HTML)?.[1];
          if (href && href.includes(`type=${type}`)) {
            link = href.replaceAll("&amp;", "&");
            return link;
          }
        }
        return null;
      },
      { timeout: 30_000, message: `no ${type} email for ${address}` },
    )
    .not.toBeNull();
  return link as unknown as string;
}

const message = (page: Page) => page.getByTestId("account-message");

async function fillSignIn(page: Page, locale: "ne" | "en", email: string, password: string) {
  await page.goto(`/${locale}/account/sign-in`);
  const form = page.locator("form[data-ready]");
  await expect(form).toBeVisible();
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="password"]').fill(password);
  await form.locator('button[type="submit"]').click();
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

test("account pages: strict nonce CSP, never cached, never indexed, accessible in both languages", async ({
  page,
}) => {
  for (const path of [
    "/ne/account/sign-in",
    "/en/account/sign-up",
    "/ne/account/forgot-password",
  ]) {
    const violations: string[] = [];
    page.on("console", (entry) => {
      if (/Content Security Policy/i.test(entry.text())) violations.push(entry.text());
    });
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    const headers = response!.headers();
    expect(headers["content-security-policy"]).toMatch(
      /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
    );
    expect(headers["content-security-policy"]).not.toContain("'unsafe-inline'");
    expect(headers["content-security-policy"]).toContain("frame-src 'none'");
    expect(headers["cache-control"]).toContain("no-store");
    expect(headers["x-robots-tag"]).toContain("noindex");
    await expect(page.locator("form[data-ready]")).toBeVisible();
    // The theme script ran under the nonce policy.
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toMatch(/light|dark/);
    await axe(page);
    expect(violations).toEqual([]);
  }
  // The reading pages keep their static policy (unchanged).
  const home = await page.request.get("/en");
  expect(home.headers()["content-security-policy"]).toContain("'unsafe-inline'");
});

test("sign up → confirm by email → signed in; the same answer for an address already used", async ({
  page,
  browser,
}) => {
  const since = Date.now();
  await page.goto("/en/account/sign-up");
  const form = page.locator("form[data-ready]");
  await form.locator('input[name="displayName"]').fill(reader.name);
  await form.locator('input[name="email"]').fill(reader.email);
  await form.locator('input[name="password"]').fill(reader.password);
  await form.locator('button[type="submit"]').click();
  await expect(message(page)).toHaveText(/Check your email/);
  const answer = await message(page).textContent();

  // Not confirmed yet: no session.
  await fillSignIn(page, "en", reader.email, reader.password);
  await expect(message(page)).toHaveText(/Sign-in failed/);

  // Signing up again with the same address gives exactly the same answer (no enumeration).
  const again = await browser.newPage();
  await again.goto("/en/account/sign-up");
  const second = again.locator("form[data-ready]");
  await second.locator('input[name="displayName"]').fill("Someone else (fabricated)");
  await second.locator('input[name="email"]').fill(reader.email);
  await second.locator('input[name="password"]').fill(reader.newPassword);
  await second.locator('button[type="submit"]').click();
  await expect(again.getByTestId("account-message")).toHaveText(answer!);
  await again.close();

  // The link works in a fresh browser context (token_hash, not a browser-bound code).
  const link = await emailLink(reader.email, since, "signup");
  expect(new URL(link).pathname).toBe("/auth/confirm");
  const elsewhere = await browser.newContext();
  const confirmPage = await elsewhere.newPage();
  await confirmPage.goto(link);
  await expect(confirmPage).toHaveURL(/\/en\/account\?welcome=1$/);
  await expect(confirmPage.getByTestId("account-notice")).toBeVisible();
  await expect(confirmPage.getByTestId("signed-in-as")).toContainText(reader.email);
  await expect(confirmPage.getByText(reader.name)).toBeVisible();

  // A reader session: aal1, no admin claim.
  const claims = decodeJwt((await accessTokenFromCookies(elsewhere))!);
  expect(claims.aal).toBe("aal1");
  expect(claims.user_role ?? null).toBeNull();

  // The link is single use.
  const reused = await (await browser.newContext()).newPage();
  await reused.goto(link);
  await expect(reused).toHaveURL(/\/en\/account\/sign-in\?link=invalid$/);
  await expect(reused.getByTestId("link-invalid")).toBeVisible();
  await elsewhere.close();
});

test("sign out, wrong password, sign in; reading pages carry nothing personal", async ({
  page,
}) => {
  await fillSignIn(page, "en", reader.email, "Wrong-password-123");
  await expect(message(page)).toHaveText(/Sign-in failed/);
  expect(await accessTokenFromCookies(page.context())).toBeNull();

  await fillSignIn(page, "ne", reader.email, reader.password);
  await expect(page).toHaveURL(/\/ne\/account$/);
  await expect(page.getByTestId("signed-in-as")).toContainText(reader.email);
  await axe(page);

  // The cached reading pages are the same for everyone: no address or name in them.
  const home = await page.goto("/ne");
  const html = await home!.text();
  expect(html).not.toContain(reader.email);
  expect(html).not.toContain(reader.name);

  // Signed-in readers are not administrators.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);

  await page.goto("/ne/account");
  await page.getByRole("button", { name: "साइन आउट" }).click();
  await expect(page).toHaveURL(/\/ne$/);
  expect(await accessTokenFromCookies(page.context())).toBeNull();
  await page.goto("/ne/account");
  await expect(page).toHaveURL(/\/ne\/account\/sign-in$/);
});

test("forgotten password: same answer for any address; the emailed link sets a new password", async ({
  page,
  browser,
}) => {
  // An address without an account gets the same answer.
  await page.goto("/en/account/forgot-password");
  let form = page.locator("form[data-ready]");
  await form.locator('input[name="email"]').fill(`nobody-${stamp}@example.com`);
  await form.locator('button[type="submit"]').click();
  await expect(message(page)).toHaveText(/Check your email/);
  const answer = await message(page).textContent();

  const since = Date.now();
  await page.goto("/en/account/forgot-password");
  form = page.locator("form[data-ready]");
  await form.locator('input[name="email"]').fill(reader.email);
  await form.locator('button[type="submit"]').click();
  await expect(message(page)).toHaveText(answer!);

  const link = await emailLink(reader.email, since, "recovery");
  const context = await browser.newContext();
  const reset = await context.newPage();
  await reset.goto(link);
  await expect(reset).toHaveURL(/\/en\/account\/new-password$/);
  const passwordForm = reset.locator("form[data-ready]");
  await passwordForm.locator('input[name="password"]').fill(reader.newPassword);
  await passwordForm.locator('input[name="confirm"]').fill(`${reader.newPassword}x`);
  await passwordForm.locator('button[type="submit"]').click();
  await expect(reset.getByTestId("account-message")).toHaveText(/different/);
  await passwordForm.locator('input[name="password"]').fill(reader.newPassword);
  await passwordForm.locator('input[name="confirm"]').fill(reader.newPassword);
  await passwordForm.locator('button[type="submit"]').click();
  await expect(reset).toHaveURL(/\/en\/account\?password=changed$/);
  await context.close();

  await fillSignIn(page, "en", reader.email, reader.password);
  await expect(message(page)).toHaveText(/Sign-in failed/);
  await fillSignIn(page, "en", reader.email, reader.newPassword);
  await expect(page).toHaveURL(/\/en\/account$/);
});

test("administrators cannot use the reader sign-in; a forged email link is refused", async ({
  page,
}) => {
  await page.context().clearCookies();
  await fillSignIn(page, "en", env("E2E_ADMIN_EMAIL"), env("E2E_ADMIN_PASSWORD"));
  await expect(message(page)).toHaveText(/Sign-in failed/);
  expect(await accessTokenFromCookies(page.context())).toBeNull();

  for (const forged of [
    "/auth/confirm?type=signup&token_hash=not-a-real-token-hash",
    "/auth/confirm?type=magiclink&token_hash=abcdefghijkl",
    "/auth/confirm?type=signup&token_hash=abcdefghijkl&next=https://example.org/",
  ]) {
    const response = await page.request.get(forged, { maxRedirects: 0 });
    expect(response.status()).toBe(303);
    expect(response.headers()["location"]).toMatch(/^\/(?:ne|en)\/account\/sign-in\?link=invalid$/);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
});

test("narrow screens: the account link is in the Contents menu and nothing overflows", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of ["/ne", "/en/account/sign-up", "/ne/account/sign-in"]) {
    await page.goto(path);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await page.goto("/en");
  await expect(page.getByTestId("account-link")).toBeHidden();
  await page.locator("summary").filter({ hasText: "Contents" }).click();
  await page.getByTestId("menu-account-link").click();
  await expect(page).toHaveURL(/\/en\/account\/sign-in$/);
});
