import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { accessTokenFromCookies, publishableKey, quote, sql, supabaseUrl } from "./support";

/**
 * Deleting an account (the owner's design 08 and decision 7, 2026-12-28), as a reader meets it:
 * fabricated readers on the LOCAL stack only. What disappears from each table, and that other
 * readers' replies stay: reader-account.spec.ts. What is said when a step fails on the way:
 * src/features/reader-auth/delete-account.test.ts.
 *
 * The page scans run in Chromium and WebKit (Firefox findings 7, 12 and 13).
 */
test.setTimeout(120_000);
const run = Date.now();
const PASSWORD = `Placeholder${run % 1000}Aa`;
const WRONG = "Incorrect password. Nothing was deleted.";
const NAME = "Placeholder leaving reader";
let people = 0;

test.afterAll(() => {
  sql(`delete from auth.users where email like ${quote(`e2e-deletion-${run}-%@example.com`)}`);
});

async function signUp(email: string) {
  const response = await fetch(`${supabaseUrl()}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: publishableKey(), "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: PASSWORD,
      data: { display_name: NAME, age_declared: 13 },
    }),
  });
  expect(response.ok).toBe(true);
  sql(`update auth.users set email_confirmed_at = now() where email = ${quote(email)}`);
  sql(
    `update public.profile_settings set preferred_locale = 'en'
     where user_id = (select id from auth.users where email = ${quote(email)})`,
  );
}
async function signIn(page: Page, email: string) {
  await page.goto("/en/account/sign-in");
  const form = page.locator("form[data-ready]").filter({ has: page.locator("[name=email]") });
  await form.locator("[name=email]").fill(email);
  await form.locator("[name=password]").fill(PASSWORD);
  await form.locator("button[type=submit]").click();
}
async function reader(browser: Browser, viewport = { width: 1280, height: 800 }) {
  const email = `e2e-deletion-${run}-${test.info().project.name}-${(people += 1)}@example.com`;
  await signUp(email);
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/en\/account$/);
  return { context, page, email };
}
/**
 * What Auth says about the account of a proof of sign-in, through the same library as deleteAccount(), which takes
 * only `user_not_found` for "it is gone". For Auth's `session_not_found` the library has an error of its own,
 * without a code: then its name.
 */
const saysAuth = async (token: string | null) => {
  const { error } = await createClient(supabaseUrl(), publishableKey()).auth.getUser(token!);
  return error?.code ?? error?.name;
};
const exists = (email: string) =>
  sql(`select count(*) from auth.users where email = ${quote(email)}`) === "1";
const form = (page: Page) =>
  page.locator("[data-testid=delete-account-form][data-ready]").filter({ visible: true });
const password = (page: Page) => form(page).locator("[name=password]");
const said = (page: Page) => form(page).getByTestId("delete-message");
const remove = (page: Page) =>
  form(page).getByRole("button", { name: "Permanently delete my account" });

async function scan(page: Page) {
  if (test.info().project.name === "firefox") return;
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

test("opened on purpose, left without a trace: Cancel, the way back and an empty password", async ({
  browser,
}) => {
  const { context, page, email } = await reader(browser);
  for (const way of [
    () => form(page).getByRole("link", { name: "Cancel" }).click(),
    () => page.locator(".delete .account-back").click(),
  ]) {
    await page.goto("/en/account/privacy");
    await page.getByTestId("delete-open").click();
    await expect(page).toHaveURL(/\/en\/account\/delete$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Delete your account?");
    await password(page).fill(PASSWORD);
    await way();
    await expect(page).toHaveURL(/\/en\/account\/privacy$/);
  }
  await page.goto("/en/account/delete");
  // The copy to take along is the same file as on the privacy page.
  const download = page.waitForEvent("download");
  await page.getByTestId("export-link").click();
  expect((await download).suggestedFilename()).toBe("gauruh-my-data.zip");
  // Last, because the browser's own reminder to fill the field in may take the next press.
  await remove(page).click();
  await expect(password(page)).toBeFocused();
  expect(exists(email)).toBe(true);
  await context.close();
});

test("a wrong password, a lost connection: nothing is gone, and it says only what is known", async ({
  browser,
}) => {
  const { context, page, email } = await reader(browser);
  await page.goto("/en/account/delete");
  await password(page).fill(`${PASSWORD}x`);
  await password(page).press("Enter");
  await expect(said(page)).toHaveText(WRONG);
  await expect(password(page)).toHaveAttribute("aria-invalid", "true");
  await expect(password(page)).toHaveValue("");
  await scan(page);
  // Offline before sending: not sent at all.
  await context.setOffline(true);
  await password(page).fill(PASSWORD);
  await remove(page).click();
  await expect(said(page)).toHaveText(/offline/i);
  await context.setOffline(false);
  // Broken off on the way: whether it arrived cannot be known here, so nothing is promised.
  await page.route("**/account/delete", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await password(page).fill(PASSWORD);
  await remove(page).click();
  await expect(said(page)).toHaveText(/could not confirm whether your account was deleted/);
  await expect(said(page)).not.toHaveText(/Nothing was deleted/);
  expect(exists(email)).toBe(true);
  await context.close();
});

test("done: pressed twice, once deleted; signed out everywhere; the address is free again", async ({
  browser,
}) => {
  const { context, page, email } = await reader(browser);
  // The same reader on another device.
  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await signIn(other, email);
  await expect(other).toHaveURL(/\/en\/account$/);
  const token = await accessTokenFromCookies(elsewhere);
  expect(await saysAuth(token)).toBeUndefined();

  await page.goto("/en/account/delete");
  await password(page).fill(PASSWORD);
  await remove(page).dblclick();
  await expect(page).toHaveURL(/\/en#account-deleted$/);
  await expect(page.getByText("Your account has been deleted.", { exact: true })).toBeInViewport();
  await expect(page.locator("#account-deleted-late")).toBeHidden();
  expect(exists(email)).toBe(false);
  expect(await saysAuth(token)).toBe("user_not_found");
  expect(await accessTokenFromCookies(context)).toBeNull();
  await scan(page);

  // Nothing of the account comes back with the browser's Back button.
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/account\/sign-in/);
  await expect(page.locator("main")).not.toContainText(email);
  // The other device may keep its proof of sign-in until that runs out (at most an hour, set at
  // Supabase): it finds nothing of the account, and can do nothing with it.
  for (const path of ["/en/account", "/en/account/security", "/en/account/privacy"]) {
    await other.goto(path);
    await expect(other.locator("body")).not.toContainText(email);
    await expect(other.locator("body")).not.toContainText(NAME);
  }
  const file = await other.request.get("/en/account/export");
  expect(await file.text()).not.toContain(email);
  expect(await file.text()).not.toContain(NAME);
  await signIn(page, email);
  await expect(page.getByTestId("account-message").filter({ visible: true })).toHaveText(
    /Sign-in failed/,
  );
  // The home page says it to nobody else.
  await page.goto("/en");
  await expect(page.locator("#account-deleted")).toBeHidden();
  // Registering with the address again gives a new, empty account.
  await signUp(email);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/en\/account$/);
  await context.close();
  await elsewhere.close();
});

test("an ended session: the page and a form left open lead to sign-in, and delete nothing", async ({
  browser,
}) => {
  const { context, page, email } = await reader(browser);
  await page.goto("/en/account/delete");
  await password(page).fill(PASSWORD);
  const token = await accessTokenFromCookies(context);
  await context.clearCookies();
  await remove(page).click();
  await expect(page).toHaveURL(/\/en\/account\/sign-in/);
  await page.goto("/en/account/delete");
  await expect(page).toHaveURL(/\/en\/account\/sign-in/);
  expect(exists(email)).toBe(true);
  // Signed out everywhere: refused with the same 403, and yet the account is there.
  sql(
    `delete from auth.sessions where user_id = (select id from auth.users where email = ${quote(email)})`,
  );
  expect(await saysAuth(token)).toBe("AuthSessionMissingError");
  await context.close();
});

test("by keyboard, on phones and wide screens, both languages and themes", async ({ browser }) => {
  const { context, page } = await reader(browser);
  for (const locale of ["en", "ne"]) {
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/${locale}/account/delete`);
      await expect(form(page)).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        if (width === 390 || width === 1440) await scan(page);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
      // The safe way out comes first.
      const [cancel, last] = [
        (await form(page).locator(".delete-actions a").boundingBox())!,
        (await form(page).locator("[type=submit]").boundingBox())!,
      ];
      if (width < 640) expect(cancel.y + cancel.height).toBeLessThanOrEqual(last.y);
      else expect(cancel.x + cancel.width).toBeLessThanOrEqual(last.x);
      for (const box of [cancel, last]) expect(box.height).toBeGreaterThanOrEqual(44);
    }
  }
  if (test.info().project.name !== "webkit") {
    await password(page).focus();
    await page.keyboard.press("Tab"); // the eye
    await page.keyboard.press("Tab");
    await expect(form(page).locator(".delete-actions a")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(form(page).locator("[type=submit]")).toBeFocused();
  }
  await context.close();
});
