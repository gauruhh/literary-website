import AxeBuilder from "@axe-core/playwright";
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
  ["sign-in account link", "/en/account/sign-in", ".auth-links a.account-link", true],
  ["404 return link", "/en/no-such-page-e1", "[data-testid=not-found] a:not(.button)", false],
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

  test(`narrow phones (${locale}): no link is left alone in the footer, names clear of arrows`, async ({
    page,
  }) => {
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/${locale}`);
      const rows = await page.locator(".site-footer nav a").evaluateAll((links) => {
        const count: Record<number, number> = {};
        for (const link of links) {
          const top = Math.round(link.getBoundingClientRect().top);
          count[top] = (count[top] ?? 0) + 1;
        }
        return Object.values(count);
      });
      expect(Math.min(...rows), `${width} px: footer rows ${rows}`).toBeGreaterThan(1);
      const gaps = await page
        .getByTestId("browse-forms")
        .locator("li")
        .evaluateAll((items) =>
          items.map((item) => {
            const range = document.createRange();
            const names = [...item.querySelectorAll("span")].map((name) => {
              range.selectNodeContents(name);
              return range.getBoundingClientRect().right;
            });
            return (
              item.querySelector(".card-arrow")!.getBoundingClientRect().left - Math.max(...names)
            );
          }),
        );
      expect(gaps).toHaveLength(4);
      expect(Math.min(...gaps), `${width} px: name and arrow`).toBeGreaterThanOrEqual(0);
    }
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

/**
 * K1 (E2 report, owner's option B, 2026-12-18): theme changes are instant. E1 had given the
 * header tools, buttons, the search clear control and reactions a 150 ms colour and background
 * transition, so a theme change faded them while the page switched at once (axe caught the
 * search label at 3.26:1 half-way). Their hover colours now change at once; press scale, the
 * underline fade and the movements stay. With reduced motion, transitions are 0s (globals.css),
 * so the whole page switches at once there too. Checked from the moment the theme attribute changes,
 * every frame for 200 ms (the old 150 ms fade and beyond): no colour or background transition
 * runs, and every control already has its final colours. Then axe at once, no wait.
 */
// The controls, and the page around them (they must switch together to stay readable).
const K1_CONTROLS =
  "html, body, .site-header, h1, .site-tool, .site-tool-text, .search-clear, .button, .reaction";

/** Starts sampling in the page; resolves with the samples once the theme has changed. */
async function sampleThemeChange(page: Page, change: () => Promise<unknown>) {
  await page.evaluate((selector) => {
    const store = window as unknown as { k1?: { done: boolean; samples: unknown[] } };
    store.k1 = { done: false, samples: [] };
    const read = (start: number) => ({
      at: Math.round(performance.now() - start),
      running: document
        .getAnimations()
        .filter(
          (animation) =>
            animation instanceof CSSTransition &&
            /^(color|background-color)$/.test(animation.transitionProperty),
        )
        .map((animation) => {
          const target = (animation.effect as KeyframeEffect).target as Element;
          return `${target.className} ${(animation as CSSTransition).transitionProperty}`;
        }),
      colours: [...document.querySelectorAll(selector)].map((element) => {
        const style = getComputedStyle(element);
        return `${style.color} ${style.backgroundColor}`;
      }),
    });
    const observer = new MutationObserver(() => {
      observer.disconnect();
      const start = performance.now();
      store.k1!.samples.push(read(start));
      const frame = () => {
        store.k1!.samples.push(read(start));
        if (performance.now() - start < 200) requestAnimationFrame(frame);
        else store.k1!.done = true;
      };
      requestAnimationFrame(frame);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
  }, K1_CONTROLS);
  await change();
  await page.waitForFunction(() => (window as unknown as { k1: { done: boolean } }).k1.done);
  return page.evaluate(
    () =>
      (
        window as unknown as {
          k1: { samples: { at: number; running: string[]; colours: string[] }[] };
        }
      ).k1.samples,
  );
}

/** No colour or background transition at any moment; every control at its final colours from
 * the moment of the change, with or without reduced motion. */
function expectInstant(
  samples: { at: number; running: string[]; colours: string[] }[],
  label: string,
) {
  expect(samples.length, label).toBeGreaterThan(3);
  expect(samples.at(-1)!.at, label).toBeGreaterThanOrEqual(150);
  const final = samples.at(-1)!.colours;
  for (const sample of samples) {
    expect(sample.running, `${label} at ${sample.at} ms`).toEqual([]);
    expect(sample.colours, `${label} at ${sample.at} ms`).toEqual(final);
  }
}

for (const motion of ["no-preference", "reduce"] as const) {
  for (const locale of ["en", "ne"] as const) {
    test(`K1: theme changes are instant for every control (${locale}, motion ${motion})`, async ({
      page,
    }, info) => {
      const phone = info.project.name.startsWith("mobile");
      await page.emulateMedia({ reducedMotion: motion, colorScheme: "light" });
      await page.goto(`/${locale}/search?q=k1`);
      const toggle = page.getByTestId("theme-toggle");
      await expect(toggle).toHaveAttribute("data-ready", "");
      // Search is a listing page: its returning header (which gives the header its background)
      // is running before the theme changes.
      await expect(page.locator(".site-header")).toHaveAttribute("data-returning", "shown");
      await expect(page.getByTestId("search-clear")).toBeVisible();

      // Light to dark, then dark to light, by the toggle: with the pointer over it on desktop
      // (hovered while the theme changes), a tap on phones.
      for (const to of ["dark", "light"]) {
        const samples = await sampleThemeChange(page, () =>
          phone
            ? toggle.tap()
            : toggle
                .hover()
                .then(() => page.mouse.down())
                .then(() => page.mouse.up()),
        );
        await expect(page.locator("html")).toHaveAttribute("data-theme", to);
        expectInstant(samples, `toggle to ${to}`);
      }
      // With keyboard focus on the toggle.
      await toggle.focus();
      const keyed = await sampleThemeChange(page, () => page.keyboard.press("Enter"));
      await expect(toggle).toBeFocused();
      expectInstant(keyed, "keyboard to dark");
      // At once after a change: axe on the whole page, no wait.
      await page.keyboard.press("Enter");
      const scan = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(scan.violations.map((v) => v.id)).toEqual([]);

      // The device preference, with no stored choice.
      await page.evaluate(() => localStorage.removeItem("theme"));
      await page.reload();
      await expect(toggle).toHaveAttribute("data-ready", "");
      await expect(page.locator(".site-header")).toHaveAttribute("data-returning", "shown");
      for (const to of ["dark", "light"] as const) {
        const samples = await sampleThemeChange(page, () =>
          page.emulateMedia({ reducedMotion: motion, colorScheme: to }),
        );
        await expect(page.locator("html")).toHaveAttribute("data-theme", to);
        expectInstant(samples, `device preference to ${to}`);
      }
    });
  }
}
