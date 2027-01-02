import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/**
 * The cookie banner and preferences (the owner's designs 01 and 02, decision 9, 2026-12-28).
 *
 * The promise behind them: nothing optional is sent before an explicit agreement, after a refusal,
 * or once the agreement is taken back or has run out, and the switch that is shown on is never
 * taken for one. The counting itself (what an agreement leads to): e2e-auth/analytics.spec.ts.
 */
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const NAME = "cookie-choice";
const WORDS = {
  en: {
    all: "Accept all",
    essential: "Reject all",
    manage: "Manage preferences",
    title: "Cookie preferences",
    accept: "Accept analytics and save",
    save: "Save preferences",
    close: "Close",
    saved: "Your choice is saved.",
  },
  ne: {
    all: "सबै स्वीकार गर्नुहोस्",
    essential: "सबै अस्वीकार गर्नुहोस्",
    manage: "प्राथमिकताहरू मिलाउनुहोस्",
    title: "कुकी प्राथमिकताहरू",
    accept: "विश्लेषण स्वीकारी सुरक्षित गर्नुहोस्",
    save: "प्राथमिकताहरू सुरक्षित गर्नुहोस्",
    close: "बन्द गर्नुहोस्",
    saved: "तपाईंको छनोट सुरक्षित भयो।",
  },
};
const LOCALES = ["en", "ne"] as const;

// The router keeps the page left behind, hidden, with its own copy of the banner.
const banner = (page: Page) => page.getByTestId("cookie-banner").filter({ visible: true });
const dialog = (page: Page) => page.getByTestId("cookie-preferences");
const footerLink = (page: Page, locale: "en" | "ne" = "en") =>
  page.locator(".site-footer").getByRole("link", { name: WORDS[locale].title });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Every request a visitor's browser makes that is not a part of a page. */
function counted(context: BrowserContext) {
  const sent: string[] = [];
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/v") sent.push("beacon");
    if (url.hostname !== "127.0.0.1" && url.protocol.startsWith("http")) sent.push(url.href);
  });
  return sent;
}
const choice = async (page: Page) =>
  (await page.context().cookies()).find((cookie) => cookie.name === NAME);
async function open(page: Page, path = "/en") {
  await page.goto(path);
  await expect(page.locator("[data-testid=theme-toggle][data-ready]")).toBeVisible();
}
/** What reaches out of the window, by its class. */
const tooWide = (page: Page, part: string) =>
  page
    .locator(`${part} *`)
    .evaluateAll((all) =>
      all
        .filter((el) => el.checkVisibility() && el.getBoundingClientRect().right > innerWidth + 1)
        .map((el) => `${el.tagName}.${el.className}`),
    );
/** Long enough for a beacon: it leaves when the browser is idle after the load. */
const settle = (page: Page) => page.waitForTimeout(1_200);

test("nothing is chosen for anyone: opening, closing and ignoring send and keep nothing", async ({
  page,
}) => {
  const sent = counted(page.context());
  await open(page);
  await expect(banner(page)).toBeVisible();
  await settle(page);
  await button(page, WORDS.en.manage).or(banner(page).getByRole("link")).first().click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole("switch")).toBeChecked();
  await expect(button(page, WORDS.en.accept)).toBeVisible();
  await dialog(page).getByRole("button", { name: WORDS.en.close }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(banner(page)).toBeVisible();
  await page.goto("/en/poetry");
  await expect(banner(page)).toBeVisible();
  await settle(page);
  expect(await choice(page)).toBeUndefined();
  expect(sent).toEqual([]);
});

test("a refusal holds, on every page and after a restart; so does an agreement", async ({
  browser,
}) => {
  for (const [name, value] of [
    [WORDS.en.essential, "essential"],
    [WORDS.en.all, "all"],
  ] as const) {
    const context = await browser.newContext();
    const sent = counted(context);
    const page = await context.newPage();
    await open(page);
    await button(page, name).click();
    await expect(banner(page)).toBeHidden();
    await expect.poll(async () => (await choice(page))?.value).toBe(value);
    const kept = (await choice(page))!;
    // Twelve months, and no value that could tell one reader from another.
    const days = (kept.expires - Date.now() / 1000) / 86_400;
    expect(days).toBeGreaterThan(364);
    expect(days).toBeLessThan(366);
    for (const path of ["/en/stories", "/ne/privacy", "/en/account/sign-in"]) {
      await page.goto(path);
      await expect(banner(page)).toBeHidden();
    }
    await settle(page);
    expect(sent.filter((what) => what !== "beacon")).toEqual([]);
    if (value === "essential") expect(sent).toEqual([]);
    else expect(sent).toContain("beacon");
    // Another day, the same browser.
    const again = await browser.newContext({ storageState: await context.storageState() });
    const later = await again.newPage();
    await open(later);
    await expect(banner(later)).toBeHidden();
    await context.close();
    await again.close();
  }
});

test("taken back in the footer, it ends at once; run out, the question comes again", async ({
  page,
}) => {
  const sent = counted(page.context());
  await open(page);
  await button(page, WORDS.en.all).click();
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  await footerLink(page).click();
  await expect(dialog(page).getByRole("switch")).toBeChecked();
  await dialog(page).getByRole("switch").uncheck();
  await button(page, WORDS.en.save).click();
  await expect(dialog(page)).toBeHidden();
  await expect.poll(async () => (await choice(page))?.value).toBe("essential");
  await expect(page.locator("#cookie-saved")).toHaveText(WORDS.en.saved);
  const until = sent.length;
  await page.goto("/en/stories");
  await settle(page);
  expect(sent).toHaveLength(until);
  // What was saved is what the preferences show.
  await footerLink(page).click();
  await expect(dialog(page).getByRole("switch")).not.toBeChecked();
  await page.keyboard.press("Escape");

  await page.context().clearCookies({ name: NAME });
  await open(page, "/en/manga");
  await expect(banner(page)).toBeVisible();
  await settle(page);
  expect(sent).toHaveLength(until);
});

test("a browser that asks not to be tracked is not asked, and stays off after Accept", async ({
  browser,
}) => {
  const context = await browser.newContext();
  await context.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { get: () => true }),
  );
  const sent = counted(context);
  const page = await context.newPage();
  await open(page);
  await expect(banner(page)).toBeHidden();
  await footerLink(page).click();
  const toggle = dialog(page).getByRole("switch");
  await expect(toggle).toBeDisabled();
  await expect(toggle).not.toBeChecked();
  await expect(dialog(page).getByText(/asks sites not to track you/)).toBeVisible();
  await button(page, WORDS.en.save).click();
  await expect.poll(async () => (await choice(page))?.value).toBe("essential");
  await context.addCookies([{ name: NAME, value: "all", url: page.url() }]);
  await page.reload();
  await settle(page);
  expect(sent).toEqual([]);
  await context.close();
});

test("still asked after a change of language, and not again once answered", async ({ page }) => {
  await open(page, "/en/stories");
  await page.locator('.site-header a[hreflang="ne"], .site-header a[lang="ne"]').first().click();
  await expect(page).toHaveURL(/\/ne\/stories$/);
  await expect(banner(page)).toBeVisible();
  await button(page, WORDS.ne.essential).click();
  await expect(banner(page)).toBeHidden();
  await page.locator('.site-header a[hreflang="en"], .site-header a[lang="en"]').first().click();
  await expect(page).toHaveURL(/\/en\/stories$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(banner(page)).toBeHidden();
});

test("the server keeps only the two answers, and only from its own pages", async ({
  request,
  baseURL,
}) => {
  const ask = (value: string, headers: Record<string, string>) =>
    request.post("/api/cookie-choice", { form: { choice: value }, headers, maxRedirects: 0 });
  const own = { origin: baseURL!, "sec-fetch-site": "same-origin" };
  const good = await ask("essential", own);
  expect(good.headers()["set-cookie"]).toMatch(/^cookie-choice=essential;/);
  expect(good.headers()["cache-control"]).toMatch(/no-store/);
  for (const [value, headers] of [
    ["everything", own],
    ["all", { origin: "https://example.org", "sec-fetch-site": "cross-site" }],
  ] as const) {
    const answer = await ask(value, headers);
    expect(answer.status()).toBeGreaterThanOrEqual(400);
    expect(answer.headers()["set-cookie"]).toBeUndefined();
  }
});

for (const locale of LOCALES) {
  test(`keyboard (${locale}): reached last, answered, and the page goes on`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === "webkit", "Tab skips links in this WebKit (system setting)");
    await open(page, `/${locale}`);
    const manage = banner(page).getByRole("link", { name: WORDS[locale].manage });
    await manage.focus();
    await page.keyboard.press("Tab");
    await expect(button(page, WORDS[locale].all)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button(page, WORDS[locale].essential)).toBeFocused();
    await manage.focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page)).toHaveAccessibleName(WORDS[locale].title);
    // Only what is in the dialog can be reached.
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      expect(
        await page.evaluate(
          () =>
            document.activeElement === document.body ||
            !!document.activeElement?.closest("#cookie-preferences"),
        ),
      ).toBe(true);
    }
    const toggle = dialog(page).getByRole("switch");
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).not.toBeChecked();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(manage).toBeFocused();
    expect(await choice(page)).toBeUndefined();
    // Answered: the banner goes, and the keyboard continues with the page.
    await button(page, WORDS[locale].essential).focus();
    await page.keyboard.press("Enter");
    await expect(banner(page)).toBeHidden();
    await expect(page.locator("#content")).toBeFocused();
    await expect(page.locator("#cookie-saved")).toHaveText(WORDS[locale].saved);
  });
}

for (const locale of LOCALES)
  test(`inside every width, larger text and both themes; axe-clean; never over the end (${locale})`, async ({
    page,
  }, info) => {
    test.slow();
    const widths = info.project.name === "desktop-chromium" ? [320, 390, 768, 1024, 1440] : [null];
    for (const width of widths) {
      if (width) await page.setViewportSize({ width, height: 800 });
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await open(page, `/${locale}/about`);
        const box = async () => (await banner(page).boundingBox())!;
        const height = page.viewportSize()!.height;
        expect(Math.round((await box()).y + (await box()).height)).toBe(height);
        // At least half of a phone stays for the page.
        expect((await box()).height).toBeLessThan(height / 2);
        const [all, essential] = await banner(page).getByRole("button").all();
        const [a, b] = [(await all!.boundingBox())!, (await essential!.boundingBox())!];
        for (const side of ["width", "height", "y"] as const)
          expect(a[side]).toBeCloseTo(b[side], 1);
        expect(a.height).toBeGreaterThanOrEqual(44);
        const look = (el: Element) => {
          const { color, backgroundColor, fontWeight } = getComputedStyle(el);
          return [color, backgroundColor, fontWeight];
        };
        expect(await all!.evaluate(look)).toEqual(await essential!.evaluate(look));
        const scan = async (part: string) => {
          const { violations } = await new AxeBuilder({ page })
            .include(part)
            .withTags(AXE_TAGS)
            .analyze();
          expect(violations.map((v) => `${locale} ${width} ${colorScheme} ${v.id}`)).toEqual([]);
        };
        await scan("#cookie-banner");
        // The end of the page: the last line of the footer lies above the banner.
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        const last = (await page.locator(".site-footer").boundingBox())!;
        expect(last.y + last.height).toBeLessThanOrEqual((await box()).y + 1);
        await footerLink(page, locale).click();
        await expect(dialog(page)).toBeVisible();
        const sheet = (await dialog(page).boundingBox())!;
        expect(sheet.x).toBeGreaterThanOrEqual(0);
        expect(sheet.y).toBeGreaterThanOrEqual(0);
        await scan("#cookie-preferences");
        // Twice the text size. (Wide layouts begin at a width counted in text sizes, so a reader
        // with such large text gets the narrow one; only that can be shown this way.)
        if ((width ?? 390) < 768) {
          await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
          expect(await tooWide(page, "#cookie-preferences"), `${locale} ${width}`).toEqual([]);
        }
        await page.keyboard.press("Escape");
        if ((width ?? 390) < 768)
          expect(await tooWide(page, "#cookie-banner"), `${locale} ${width}`).toEqual([]);
      }
    }
  });

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("nothing runs, so nothing is asked; the link leads to the words about it", async ({
    page,
  }) => {
    const sent = counted(page.context());
    await page.goto("/en");
    await expect(banner(page)).toBeHidden();
    await footerLink(page).click();
    await expect(page).toHaveURL(/\/en\/privacy#section-1$/);
    await expect(page.locator("#section-1")).toBeVisible();
    expect(sent).toEqual([]);
  });
});
