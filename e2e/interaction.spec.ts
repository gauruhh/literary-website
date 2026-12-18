import { expect, test, type Page } from "@playwright/test";

/**
 * Phase 7 P7-5 E1 (owner, 2026-12-18): small interaction feedback, CSS only.
 * - Links show a thin scarlet underline on hover where a real pointer hovers (OD-06 option A);
 *   the text keeps its colour; touch screens never get a stuck hover; with reduced motion the
 *   underline appears at once.
 * - Pressed buttons scale to 0.98 (none with reduced motion).
 * - "Back to top" in the footer moves keyboard focus to the header.
 * - The footer fits a 320 px screen in both languages.
 * Pages without a database: About and the sign-in page.
 */

const isMobile = (projectName: string) => projectName.startsWith("mobile");
const SCARLET = "rgb(255, 0, 24)";
const TRANSPARENT = "rgba(0, 0, 0, 0)";

function style(page: Page, selector: string, property: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);
}

test("links: a scarlet underline on hover with a real pointer, none on touch screens", async ({
  page,
}, info) => {
  await page.goto("/en/about");
  const link = ".site-footer-links a";
  const colour = await style(page, link, "color");
  expect(await style(page, link, "text-decoration-color")).toBe(TRANSPARENT);
  await page.locator(link).first().hover();
  if (isMobile(info.project.name)) {
    // A touch screen has no hover: the rule never applies, so nothing can stay stuck.
    expect(
      await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches),
    ).toBe(false);
    await page.waitForTimeout(250);
    expect(await style(page, link, "text-decoration-color")).toBe(TRANSPARENT);
  } else {
    await expect.poll(() => style(page, link, "text-decoration-color")).toBe(SCARLET);
  }
  // The text keeps its colour either way.
  expect(await style(page, link, "color")).toBe(colour);
});

// E1 review corrections (owner, 2026-12-18): links with an always-visible underline (account
// pages, the protected landing, the work page's resume link) turn that line scarlet; the 404
// link takes the hover underline; a current header link keeps only its own mark.
for (const [name, path, selector, always] of [
  ["sign-in account link", "/en/account/sign-in", "main ul a", true],
  ["404 return link", "/en/no-such-page-e1", "[data-testid=not-found] a", false],
] as const) {
  test(`links: ${name} shows the scarlet line on hover, the text colour kept`, async ({
    page,
  }, info) => {
    await page.goto(path);
    const link = page.locator(selector).first();
    await expect(link).toBeVisible();
    const colour = await style(page, selector, "color");
    expect(await style(page, selector, "text-decoration-line")).toBe("underline");
    const resting = await style(page, selector, "text-decoration-color");
    expect(resting).toBe(always ? colour : TRANSPARENT);
    await link.hover();
    if (isMobile(info.project.name)) {
      await page.waitForTimeout(250);
      expect(await style(page, selector, "text-decoration-color")).toBe(resting);
    } else {
      await expect.poll(() => style(page, selector, "text-decoration-color")).toBe(SCARLET);
    }
    expect(await style(page, selector, "color")).toBe(colour);
  });
}

test("links: hovering the current header link adds no second line", async ({ page }, info) => {
  test.skip(isMobile(info.project.name), "The header links are in the menu on phones");
  await page.goto("/en/poetry");
  const current = page.locator('.site-nav a[aria-current="page"]');
  await expect(current).toHaveCount(1);
  const mark = await current.evaluate((el) => getComputedStyle(el).borderBottomColor);
  await current.hover();
  await page.waitForTimeout(250);
  const line = await current.evaluate((el) => {
    const s = getComputedStyle(el);
    return s.textDecorationLine === "none" || s.textDecorationColor === "rgba(0, 0, 0, 0)";
  });
  expect(line).toBe(true);
  expect(await current.evaluate((el) => getComputedStyle(el).borderBottomColor)).toBe(mark);
  // Another header link still takes the hover underline.
  const other = page.locator('.site-nav a:not([aria-current="page"])').first();
  await other.hover();
  await expect
    .poll(() => other.evaluate((el) => getComputedStyle(el).textDecorationColor))
    .toBe(SCARLET);
});

test("links: with reduced motion the underline has no animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en/about");
  const duration = await style(page, ".site-footer-links a", "transition-duration");
  expect(parseFloat(duration)).toBeLessThan(0.001);
});

test("buttons: pressed scales to 0.98, and not at all with reduced motion", async ({ page }) => {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/en/account/sign-in");
    const button = page.locator("main button[type=submit]").first();
    await button.hover();
    await page.mouse.down();
    if (reducedMotion === "reduce") {
      await page.waitForTimeout(150);
      expect(await button.evaluate((el) => getComputedStyle(el).scale)).toBe("none");
    } else {
      await expect.poll(() => button.evaluate((el) => getComputedStyle(el).scale)).toBe("0.98");
    }
    await page.mouse.up();
  }
});

for (const locale of ["en", "ne"] as const) {
  test(`Back to top (${locale}): returns to the top and keyboard focus continues from the header`, async ({
    page,
  }) => {
    await page.goto(`/${locale}/about`);
    const top = page.getByTestId("back-to-top");
    await expect(top).toHaveText(locale === "en" ? "Back to top" : "माथि जानुहोस्");
    await top.scrollIntoViewIfNeeded();
    await top.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#top$/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    // The next Tab lands inside the header, wherever the browser put the focus.
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest(".site-header"))).toBe(true);
  });

  test(`footer (${locale}) fits 320 px without sideways scrolling`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    const page = await context.newPage();
    await page.goto(`/${locale}/about`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const boxes = await page
      .locator(".site-footer a")
      .evaluateAll((links) => links.map((a) => a.getBoundingClientRect().toJSON()));
    expect(boxes.length).toBeGreaterThan(5);
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(320);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
    await context.close();
  });
}
