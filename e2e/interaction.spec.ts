import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Interaction feedback (P7-5 E1, 2026-12-18; one colour feedback for the whole site, owner,
 * P7-8 B, 2026-12-28), CSS only but for the touch mark on <html>.
 * - Standalone links, titles and icons turn scarlet under the mouse and while pressed, and go
 *   back; they have no line under them, and nothing moves. Icon and words change together.
 * - No stuck colour on touch screens, nor on a laptop with a mouse and a touch screen.
 * - The current header link keeps only its own mark. Reduced motion: colours change at once.
 * - Pressed buttons scale to 0.98 (none with reduced motion); links and icons never do.
 * - "Back to top" in the footer moves keyboard focus to the header.
 * - The footer fits a 320 px screen in both languages.
 * Pages without a database: About, the sign-in page and the 404 page. The titles, chapters and
 * recommendations: e2e-auth/reading.spec.ts.
 */

const isMobile = (projectName: string) => projectName.startsWith("mobile");
/**
 * The scarlet of interactive elements (owner, 2026-12-28; DESIGN.md): the bright one for icons and
 * large text, the closest readable red for small text on the page, and a third for small text on
 * the quiet surface (footer, cards).
 */
const BRIGHT = { light: "255 0 24", dark: "255 0 24" } as const;
const SMALL = { light: "224 0 22", dark: "255 0 24" } as const;
const ON_SURFACE = { light: "200 0 26", dark: "255 90 102" } as const;

/** 0–255 channels: a mixed colour is written color(srgb …), not rgb(…). */
const channels = (value: string) =>
  value
    .match(/[\d.]+(?:e-?\d+)?/g)!
    .slice(0, 3)
    .map((n) => Number(n) * (value.startsWith("color(") ? 255 : 1));
const ink = async (target: Locator) =>
  channels(await target.first().evaluate((el) => getComputedStyle(el).color))
    .map(Math.round)
    .join(" ");
const line = (target: Locator) =>
  target.first().evaluate((el) => getComputedStyle(el).textDecorationLine);
const box = (target: Locator) =>
  target.first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [r.x, r.y + scrollY, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(" ");
  });

for (const theme of ["light", "dark"] as const) {
  for (const [name, path, selector, accent] of [
    ["footer link", "/en/about", ".site-footer-links a", ON_SURFACE],
    ["footer link in Nepali", "/ne/about", ".site-footer-links a", ON_SURFACE],
    ["Back to top", "/en/about", ".site-footer-top", ON_SURFACE],
    ["social icon in the footer", "/ne/contact", ".site-footer .social-link", BRIGHT],
    ["social icon on About", "/en/about", ".about .social-link", BRIGHT],
    ["header icon", "/en/about", ".site-header button.site-tool:visible", BRIGHT],
    ["account link", "/en/account/sign-in", ".auth-links a.account-link", ON_SURFACE],
    ["404 link", "/en/no-such-page-e1", "[data-testid=not-found] a:not(.button)", SMALL],
  ] as const) {
    test(`links (${theme}): ${name} is scarlet under the pointer and pressed, never underlined`, async ({
      page,
    }, info) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(path);
      const link = page.locator(selector).first();
      await expect(link).toBeVisible();
      await link.scrollIntoViewIfNeeded();
      const resting = await ink(link);
      const place = await box(link);
      const icon = link.locator("svg");
      const hasIcon = (await icon.count()) > 0;
      expect(resting).not.toBe(accent[theme]);
      expect(await line(link)).toBe("none");

      await link.hover();
      if (isMobile(info.project.name)) {
        // A touch screen has no hover: the rule never applies, so nothing can stay stuck.
        expect(
          await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches),
        ).toBe(false);
        await page.waitForTimeout(250);
        expect(await ink(link)).toBe(resting);
      } else {
        await expect.poll(() => ink(link)).toBe(accent[theme]);
        if (hasIcon) expect(await ink(icon)).toBe(accent[theme]);
      }

      await page.mouse.down();
      await expect.poll(() => ink(link)).toBe(accent[theme]);
      if (hasIcon) expect(await ink(icon)).toBe(accent[theme]);
      expect(await line(link)).toBe("none");
      expect(await box(link)).toBe(place);
      expect(await link.evaluate((el) => getComputedStyle(el).scale)).toBe("none");

      // Away and released (no click): the colour goes back.
      await page.mouse.move(1, 1);
      await page.mouse.up();
      await expect.poll(() => ink(link)).toBe(resting);
    });
  }
}

test("links: a tap on a laptop with a touch screen leaves no colour behind", async ({
  page,
}, info) => {
  test.skip(isMobile(info.project.name), "Phones never hover; checked above");
  await page.goto("/en/about");
  const link = page.locator(".site-footer-links a").first();
  const resting = await ink(link);
  await link.hover();
  await expect.poll(() => ink(link)).toBe(ON_SURFACE.light);
  // The browser keeps :hover after a tap there; the last pointer was a finger.
  await link.evaluate((el) =>
    el.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })),
  );
  expect(await link.evaluate((el) => el.matches(":hover"))).toBe(true);
  await expect.poll(() => ink(link)).toBe(resting);
  // The mouse again: the hover is back.
  await page.mouse.move(1, 1);
  await link.hover();
  await expect.poll(() => ink(link)).toBe(ON_SURFACE.light);
});

test("links: the current header link keeps its own mark and colour", async ({ page }, info) => {
  test.skip(isMobile(info.project.name), "The header links are in the menu on phones");
  await page.goto("/en/poetry");
  const current = page.locator('.site-nav a[aria-current="page"]');
  await expect(current).toHaveCount(1);
  const read = () =>
    current.evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.color, s.borderBottomColor, s.textDecorationLine].join(" | ");
    });
  const resting = await read();
  await current.hover();
  await page.waitForTimeout(250);
  expect(await read()).toBe(resting);
  // Another header link takes the colour.
  const other = page.locator('.site-nav a:not([aria-current="page"])').first();
  await other.hover();
  await expect.poll(() => ink(other)).toBe(SMALL.light);
});

test("links: with reduced motion the colour has no animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en/about");
  const duration = await page
    .locator(".site-footer-links a")
    .first()
    .evaluate((el) => getComputedStyle(el).transitionDuration);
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

  test(`narrow phones (${locale}): no link is left alone in the footer`, async ({ page }) => {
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
    }
  });

  test(`footer (${locale}) fits 320 px without sideways scrolling`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    const page = await context.newPage();
    // About closes with the four icons itself, so its footer leaves them out; elsewhere they show.
    for (const [path, icons] of [
      ["about", 0],
      ["privacy", 4],
    ] as const) {
      await page.goto(`/${locale}/${path}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
      const links = page.locator(".site-footer a").filter({ visible: true });
      await expect(links.and(page.locator(".social-link"))).toHaveCount(icons);
      const boxes = await links.evaluateAll((all) =>
        all.map((a) => a.getBoundingClientRect().toJSON()),
      );
      expect(boxes.length).toBeGreaterThan(5);
      for (const box of boxes) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(320);
        expect(box.height).toBeGreaterThanOrEqual(24);
      }
    }
    await context.close();
  });
}

/**
 * K1 (E2 report, owner's option B, 2026-12-18): theme changes are instant. E1 had given the
 * header tools, buttons, the search clear control and reactions a 150 ms colour and background
 * transition, so a theme change faded them while the page switched at once (axe caught the
 * search label at 3.26:1 half-way). Since P7-8 B only
 * `--tint` animates, never a colour; press scale and the movements stay. With reduced motion, transitions are 0s (globals.css),
 * so the whole page switches at once there too. Checked from the moment the theme attribute changes,
 * every frame for 200 ms (the old 150 ms fade and beyond): no colour or background transition
 * runs, and every control already has its final colours. Then axe at once, no wait.
 */
// The controls, and the page around them (they must switch together to stay readable).
const K1_CONTROLS =
  "html, body, .site-header, h1, .site-tool:not([data-testid=theme-toggle]), .site-tool-text, .search-clear, .button, .engage-button";
// The toggle itself answers the pointer in scarlet and goes back (P7-8 B) while the theme changes
// under it: every frame must be the new theme's ink, its accent or a mix of the two, never a
// colour of the old theme. Both ends are readable on both of the theme's surfaces.
const TOGGLE_ENDS = {
  light: [
    [41, 38, 32],
    [255, 0, 24],
  ],
  dark: [
    [239, 233, 222],
    [255, 0, 24],
  ],
} as const;

type ThemeSample = {
  at: number;
  running: string[];
  colours: string[];
  theme: "light" | "dark";
  toggle: string;
};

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
      theme: document.documentElement.dataset.theme,
      toggle: getComputedStyle(document.querySelector("[data-testid=theme-toggle]")!).color,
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
          k1: { samples: ThemeSample[] };
        }
      ).k1.samples,
  );
}

/** No colour or background transition at any moment; every control at its final colours from
 * the moment of the change, with or without reduced motion. */
function expectInstant(samples: ThemeSample[], label: string) {
  expect(samples.length, label).toBeGreaterThan(3);
  expect(samples.at(-1)!.at, label).toBeGreaterThanOrEqual(150);
  const final = samples.at(-1)!.colours;
  for (const sample of samples) {
    expect(sample.running, `${label} at ${sample.at} ms`).toEqual([]);
    expect(sample.colours, `${label} at ${sample.at} ms`).toEqual(final);
    const [from, to] = TOGGLE_ENDS[sample.theme];
    const now = channels(sample.toggle);
    const part = (now[1]! - from[1]!) / (to[1]! - from[1]!);
    expect(part, `${label}: the toggle at ${sample.at} ms`).toBeGreaterThanOrEqual(-0.02);
    expect(part, `${label}: the toggle at ${sample.at} ms`).toBeLessThanOrEqual(1.02);
    for (const n of [0, 1, 2]) {
      const mixed = from[n]! + part * (to[n]! - from[n]!);
      expect(Math.abs(now[n]! - mixed), `${label}: ${sample.toggle}`).toBeLessThan(3);
    }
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
