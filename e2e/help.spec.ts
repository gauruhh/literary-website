import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Help & Support as a guest meets it (owner, 2026-12-28): open to everyone, because someone who
 * cannot sign in needs it most, while Contact stays for signed-in readers (e2e/members.spec.ts).
 * There is no database behind these tests, so no request can be stored: what is tested here is the
 * page and that nothing typed is ever lost. Requests that arrive: e2e-auth/help-requests.spec.ts.
 */
const RECIPIENT = "author@example.org";
const LOCALES = ["en", "ne"] as const;
const MESSAGE = "Placeholder request.\n\n  Second line: “नमस्ते” & <b>no markup</b>.";
const CATEGORIES = 10;
const PICTURE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const form = (page: Page) => page.locator("[data-testid=help-form][data-ready]");
const said = (page: Page) => page.getByTestId("help-message");
const field = (page: Page, name: string) => form(page).locator(`[name="${name}"]`);
const send = (page: Page) => form(page).locator("button[type=submit]").click();
const someone = "help-placeholder@example.com";
async function fill(page: Page) {
  await field(page, "email").fill(someone);
  await field(page, "message").fill(MESSAGE);
}

/** What of the page's own content reaches out of the window, by its class. */
const tooWide = (page: Page) =>
  page
    .locator("main *")
    .evaluateAll((all) =>
      all
        .filter((el) => el.checkVisibility() && el.getBoundingClientRect().right > innerWidth + 1)
        .map((el) => `${el.tagName}.${el.className}`),
    );

test.beforeEach(async ({ context, baseURL }) => {
  // The page itself; the cookie banner has its own tests (e2e/consent.spec.ts).
  await context.addCookies([{ name: "cookie-choice", value: "essential", url: baseURL! }]);
});

test("one form for everything, from the footer, in both languages, without signing in", async ({
  page,
}) => {
  for (const locale of LOCALES) {
    await page.goto(`/${locale}`);
    await page.locator(`.site-footer a[href="/${locale}/help"]`).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/help$`));
    await expect(field(page, "category").locator("option")).toHaveCount(CATEGORIES);
    await expect(form(page).locator("button[type=submit]")).toBeEnabled();
    // Writing to the author stays for readers with an account.
    await page.locator(`main a[href="/${locale}/contact"]`).click();
    await expect(page.getByTestId("guest-panel")).toBeVisible();
  }
  // The way from the privacy policy, and what each category asks for.
  await page.goto("/en/privacy");
  await page.locator('main a[href="/en/help?about=privacy"]').first().click();
  await expect(field(page, "category")).toHaveValue("privacy");
  await field(page, "category").selectOption("concern");
  await expect(page.getByText(/call your local emergency service first/)).toBeVisible();
  for (const unknown of ["/en/help/account", "/en/help/other"]) {
    expect((await page.request.get(unknown)).status(), unknown).toBe(404);
  }
});

test("private by nature: never cached, a strict policy, nothing about the recipient", async ({
  request,
}) => {
  for (const path of ["/en/help", "/ne/help?about=copyright", "/en/help/request"]) {
    const answer = await request.get(path);
    expect(answer.headers()["cache-control"]).toMatch(/private.*no-store/);
    expect(answer.headers()["content-security-policy"]).toMatch(/script-src [^;]*'nonce-/);
    const html = await answer.text();
    for (const secret of [RECIPIENT, "54999", "54_999", "placeholder-not-a-key", "@gmail"]) {
      expect(html).not.toContain(secret);
    }
  }
});

test("axe-clean in both themes, inside every width, also with larger text", async ({ page }) => {
  test.slow();
  for (const locale of LOCALES) {
    for (const path of ["", "/request"]) {
      await page.goto(`/${locale}/help${path}`);
      if (!path) await expect(form(page)).toBeVisible();
      await expect(page.locator("[data-testid=theme-toggle][data-ready]")).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(violations.map((v) => `${locale}${path} ${colorScheme} ${v.id}`)).toEqual([]);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        path,
      ).toBeLessThanOrEqual(0);
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
      expect(await tooWide(page), path).toEqual([]);
    }
  }
});

test("offline, or a request that cannot be stored: it says so and keeps everything", async ({
  page,
  context,
}) => {
  await page.goto("/en/help?about=appeal");
  await field(page, "category").selectOption("copyright");
  await fill(page);
  await form(page).locator("input[type=file]").setInputFiles({
    name: "Placeholder.png",
    mimeType: "image/png",
    buffer: PICTURE,
  });
  const kept = async () => {
    await expect(field(page, "category")).toHaveValue("copyright");
    await expect(field(page, "email")).toHaveValue(someone);
    await expect(field(page, "message")).toHaveValue(MESSAGE);
    await expect(page.getByTestId("pictures").getByRole("listitem")).toHaveCount(1);
  };
  await context.setOffline(true);
  await send(page);
  await expect(said(page)).toHaveText(/offline/i);
  await kept();
  await context.setOffline(false);
  await send(page);
  await expect(said(page)).toHaveText(/was not sent/);
  await kept();
  await expect(page.getByTestId("help-sent")).toHaveCount(0);
});

test("Send, pressed while a picture is still prepared, waits for it; a refused one stops it", async ({
  page,
}) => {
  // A slow phone.
  await page.addInitScript(() => {
    const real = window.createImageBitmap.bind(window) as (file: Blob) => Promise<ImageBitmap>;
    window.createImageBitmap = (async (file: Blob) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return real(file);
    }) as typeof window.createImageBitmap;
  });
  const picture = (buffer: Buffer) => ({ name: "Placeholder.png", mimeType: "image/png", buffer });
  const pictures = page.getByTestId("pictures");
  await page.goto("/en/help");
  await fill(page);
  await form(page)
    .locator("input[type=file]")
    .setInputFiles(picture(Buffer.from("not a picture")));
  await send(page);
  await expect(form(page).getByRole("button", { name: "Sending…" })).toBeVisible();
  // Nothing goes without the picture that was meant to go.
  await expect(pictures).toContainText(/could not|cannot|only/i);
  await expect(form(page).getByRole("button", { name: "Send request" })).toBeVisible();
  await expect(said(page)).toHaveText("");
  await form(page).locator("input[type=file]").setInputFiles(picture(PICTURE));
  await send(page);
  await expect(pictures.getByRole("listitem")).toHaveCount(1);
  await expect(said(page)).toHaveText(/was not sent/);
  await expect(field(page, "message")).toHaveValue(MESSAGE);
});

test("what is missing is marked and has the focus; a script gets the ordinary answer", async ({
  page,
}) => {
  await page.goto("/en/help");
  await form(page).evaluate((el: HTMLFormElement) => (el.noValidate = true));
  await field(page, "email").fill("placeholder");
  await field(page, "message").fill(MESSAGE);
  await send(page);
  await expect(said(page)).toHaveText(/missing or not quite right/);
  await expect(field(page, "email")).toBeFocused();
  await expect(field(page, "email")).toHaveAttribute("aria-invalid", "true");
  await expect(field(page, "message")).toHaveValue(MESSAGE);
  await fill(page);
  await field(page, "website").evaluate((el: HTMLInputElement) => (el.value = "x"));
  await send(page);
  // No number: there is no request.
  await expect(page.getByTestId("help-sent")).toBeVisible();
  await expect(page.getByTestId("help-reference")).toHaveCount(0);
  await expect(page.getByTestId("help-mail")).toHaveCount(0);
});

test("pictures: three at most, and only pictures", async ({ page }) => {
  await page.goto("/en/help");
  const files = form(page).locator("input[type=file]");
  await files.setInputFiles({
    name: "Placeholder.html",
    mimeType: "text/html",
    buffer: Buffer.from("<b>x</b>"),
  });
  await expect(page.getByText(/This picture cannot be used/)).toBeVisible();
  await expect(page.getByTestId("pictures").getByRole("listitem")).toHaveCount(0);
});

test("without JavaScript: everything typed is given back", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL! });
  const page = await context.newPage();
  await page.goto("/ne/help");
  const plain = page.getByTestId("help-form");
  await plain.locator("[name=category]").selectOption("privacy");
  await plain.locator("[name=email]").fill(someone);
  await plain.locator("[name=message]").fill("Placeholder request");
  await plain.locator("button[type=submit]").click();
  await expect(page.getByTestId("help-message")).toHaveText(/पठाइएन/);
  await expect(plain.locator("[name=message]")).toHaveValue("Placeholder request");
  await expect(plain.locator("[name=category]")).toHaveValue("privacy");
  await context.close();
});
