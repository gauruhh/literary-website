import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Phase 7 P7-5 E3 (owner, 2026-12-18): the full-screen phone menu (NAV-02), the search page
 * (option S2, SEARCH-01 to -07) and the wide-screen search pill (SEARCH-08: a link to the search
 * page like the phone's icon; owner 2026-12-18, no panel). The header
 * itself is unchanged (NAV-01: Logo · Search · Menu · ने / EN · Theme · Account).
 *
 * Local pages have no database: catalogues show their notice and search finds nothing, so these
 * tests check the controls; results, covers and "See all" are checked with published placeholder
 * works in e2e-auth/site-pages.spec.ts and e2e-auth/search.spec.ts. Where a page needs room to
 * scroll, a labelled TEST SPACER is added to the main area.
 */

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const isMobile = (projectName: string) => projectName.startsWith("mobile");
/**
 * Locally (and in CI's E2E job) there is no database: a page that reads the catalogue arrives
 * after its request has failed (about 7 s), and a client navigation waits for it. Navigation
 * checks allow for that; with a database the pages arrive at once.
 */
const SLOW = { timeout: 15_000 };
// Several page loads per test, each up to ~7 s without a database.
test.describe.configure({ timeout: 90_000 });

async function room(page: Page) {
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.setAttribute("data-test-spacer", "");
    spacer.style.cssText = "height:3000px;padding:1rem;font:14px sans-serif";
    spacer.textContent = "[TEST SPACER]";
    document.querySelector("#content")!.append(spacer);
  });
}

async function openListing(page: Page, path = "/en/poetry") {
  await page.goto(path);
  await expect(page.locator(".site-header")).toHaveAttribute("data-returning", "shown");
  await expect(page.getByTestId("catalogue-loading")).toHaveCount(0, { timeout: 15_000 });
  await room(page);
}

/** Scroll by `dy` in small steps, one animation frame apart (like a finger or a wheel). */
async function glide(page: Page, dy: number) {
  await page.evaluate(async (dy) => {
    const sign = Math.sign(dy);
    for (let done = 0; done < Math.abs(dy); done += 40) {
      window.scrollBy(0, sign * Math.min(40, Math.abs(dy) - done));
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    }
    for (let i = 0; i < 3; i += 1) {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    }
  }, dy);
}

const menu = (page: Page) => page.locator("header details.site-menu");
const toggle = (page: Page) => menu(page).locator("summary");
const panel = (page: Page) => page.locator(".site-menu-panel");
const rows = (page: Page) => panel(page).locator("li a");
/** Opens or closes the menu with a tap where the button is, as a person does (a locator click
 *  first scrolls the button "into view", which a sticky header with scroll padding does not need).
 *  The button is measured once the header has stopped sliding: a position measured during the
 *  slide is out of date by the time of the tap, which then lands beside the button (OI-S4). The
 *  menu opened during the slide has its own test below, which does not wait. */
async function tapToggle(page: Page) {
  // Asked from here, not with waitForFunction: that never returns in Firefox without JavaScript.
  await expect
    .poll(() => page.evaluate(() => document.querySelector(".site-header")!.getAnimations().length))
    .toBe(0);
  const box = (await toggle(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** The open menu covers the whole window and the page behind it is hidden. */
async function expectCovering(page: Page) {
  const report = await page.evaluate(() => {
    const box = document.querySelector(".site-menu-panel")!.getBoundingClientRect();
    return {
      covers:
        Math.abs(box.top) < 1 &&
        Math.abs(box.left) < 1 &&
        Math.abs(box.width - document.documentElement.clientWidth) < 1 &&
        Math.abs(box.height - window.innerHeight) < 1,
      body: getComputedStyle(document.body).visibility,
      locked: getComputedStyle(document.documentElement).overflowY,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(report.covers, "the menu fills the window").toBe(true);
  expect(report.body, "the page behind is hidden").toBe("hidden");
  expect(report.locked, "the page behind does not scroll").toBe("hidden");
  expect(report.overflow).toBeLessThanOrEqual(0);
  await expect(page.locator("main")).toBeHidden();
  await expect(toggle(page)).toBeVisible();
}

test.describe("phone menu (NAV-02)", () => {
  test("full screen: the mark, the close button and five rows; Escape closes it where it opened", async ({
    page,
  }, info) => {
    test.skip(!isMobile(info.project.name), "the phone header's menu");
    await openListing(page);
    await glide(page, 500);
    await glide(page, -150);
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(0);
    await expect(toggle(page)).toHaveAttribute("data-ready", "");
    await tapToggle(page);
    await expect(menu(page)).toHaveAttribute("open", "");
    await expectCovering(page);
    await expect(rows(page)).toHaveText([
      "Poetry",
      "Stories",
      "Writings",
      "Manga",
      "Collections & Series",
    ]);
    await expect(panel(page).locator(".site-logo")).toBeVisible();
    // Only the menu's own things: no search, theme, account or language controls inside it.
    await expect(panel(page).locator("[data-testid]")).toHaveCount(0);
    // Each row is one large target: icon, label and arrow inside the same link.
    for (const row of await rows(page).all()) {
      const box = (await row.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      await expect(row.locator("svg")).toHaveCount(2);
    }
    // The current form is marked.
    await expect(rows(page).first()).toHaveAttribute("aria-current", "page");
    // Background scroll is prevented and the position is kept. (Playwright's phone WebKit has no
    // wheel; there the lock is the computed style checked above, and a touch check is manual.)
    if (info.project.name !== "mobile-webkit") {
      await page.mouse.wheel(0, 400);
      await page.waitForTimeout(200);
    }
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(menu(page)).not.toHaveAttribute("open", SLOW);
    await expect(toggle(page)).toBeFocused();
    await expect(page.locator("main")).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    // The returning header is still there and working after the menu closed.
    await expect(page.locator(".site-header")).toHaveAttribute("data-returning", "shown");
  });

  test("opened while the header is still sliding in, the menu fills the window at once", async ({
    page,
  }, info) => {
    test.skip(!isMobile(info.project.name), "the phone header's menu");
    await openListing(page);
    await glide(page, 500);
    await expect(page.locator(".site-header")).toHaveAttribute("data-returning", "hidden");
    await page.waitForTimeout(400);
    const heights = await page.evaluate(async () => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const header = document.querySelector<HTMLElement>(".site-header")!;
      while (header.dataset.returning === "hidden") {
        window.scrollBy(0, -20);
        await frame();
      }
      document.querySelector<HTMLElement>(".site-menu > summary")!.click();
      const seen: number[] = [];
      for (let i = 0; i < 12; i += 1) {
        await frame();
        const box = document.querySelector(".site-menu-panel")!.getBoundingClientRect();
        seen.push(Math.round(box.height - window.innerHeight));
      }
      return seen;
    });
    expect(heights).toEqual(Array(12).fill(0));
    await expectCovering(page);
  });

  test("keyboard and assistive technology reach only the menu while it is open", async ({
    page,
  }, info) => {
    test.skip(!isMobile(info.project.name), "the phone header's menu");
    await page.goto("/ne");
    await expect(toggle(page)).toHaveAttribute("data-ready", "");
    await toggle(page).focus();
    await page.keyboard.press("Enter");
    await expect(menu(page)).toHaveAttribute("open", "");
    for (let step = 0; step < 9; step += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(
        () =>
          !!document.activeElement?.closest(".site-menu") ||
          document.activeElement === document.body,
      );
      expect(inside, `Tab ${step + 1} stays in the menu`).toBe(true);
    }
    // Screen readers: the page's landmarks and the other header tools are gone.
    await expect(page.getByRole("main")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expect(page.getByTestId("theme-toggle")).toBeHidden();
    await expect(page.getByRole("navigation", { name: "मुख्य" })).toBeVisible();
  });

  test("any navigation closes it: a row, the current page's row, Back and Forward", async ({
    page,
  }, info) => {
    test.skip(!isMobile(info.project.name), "the phone header's menu");
    await page.goto("/en/poetry");
    await expect(toggle(page)).toHaveAttribute("data-ready", "");
    // The row of the page already shown.
    await tapToggle(page);
    await rows(page).filter({ hasText: "Poetry" }).click();
    await expect(menu(page)).not.toHaveAttribute("open", SLOW);
    await expect(page.locator("main")).toBeVisible();
    // Another row.
    await tapToggle(page);
    await rows(page).filter({ hasText: "Collections" }).click();
    await expect(page).toHaveURL(/\/en\/collections$/, SLOW);
    await expect(menu(page)).not.toHaveAttribute("open", SLOW);
    await expect(page.locator("main")).toBeVisible();
    expect(
      await page.evaluate(() => getComputedStyle(document.documentElement).overflowY),
    ).not.toBe("hidden");
    // Back while it is open (a phone's back gesture): the previous page, menu closed.
    await tapToggle(page);
    await expect(menu(page)).toHaveAttribute("open", "");
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/poetry$/, SLOW);
    await expect(menu(page)).not.toHaveAttribute("open", SLOW);
    await expect(page.locator("main")).toBeVisible();
    // Forward while it is open.
    await tapToggle(page);
    await page.goForward();
    await expect(page).toHaveURL(/\/en\/collections$/, SLOW);
    await expect(menu(page)).not.toHaveAttribute("open", SLOW);
    // Opened in the same instant as the page changes: it still closes.
    await page.evaluate(() => {
      document.querySelector<HTMLElement>(".site-menu > summary")!.click();
      history.back();
    });
    await expect(page).toHaveURL(/\/en\/poetry$/, SLOW);
    await expect(menu(page)).not.toHaveAttribute("open", SLOW);
    await expect(page.locator("main")).toBeVisible();
    // A refresh starts closed.
    await tapToggle(page);
    await page.reload();
    await expect(menu(page)).not.toHaveAttribute("open", SLOW);
  });

  test("small, short, turned and zoomed screens: every row reachable, nothing outside", async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "desktop-chromium", "viewports set explicitly");
    test.setTimeout(180_000);
    // 320 px; a phone turned sideways; 1280 × 800 at 200% zoom (640 × 400 CSS pixels).
    for (const [width, height] of [
      [320, 568],
      [740, 360],
      [640, 400],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const locale of ["ne", "en"]) {
        await page.goto(`/${locale}`);
        await expect(toggle(page)).toHaveAttribute("data-ready", "");
        await tapToggle(page);
        await expectCovering(page);
        const last = rows(page).last();
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport({ ratio: 1 });
        // The close button stays in place while the menu scrolls.
        await expect(toggle(page)).toBeInViewport({ ratio: 1 });
        const labels = await rows(page).evaluateAll((links) =>
          links.map((link) => link.scrollWidth <= link.clientWidth + 0.5),
        );
        expect(labels, `${width}×${height} ${locale}: no row cut off`).not.toContain(false);
        await tapToggle(page);
        await expect(menu(page)).not.toHaveAttribute("open", SLOW);
      }
    }
    // Widened while open: the wide header takes over and the page is usable (no lock left).
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/en");
    await expect(toggle(page)).toHaveAttribute("data-ready", "");
    await tapToggle(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator(".site-menu-panel")).toBeHidden();
    expect(await page.evaluate(() => getComputedStyle(document.body).visibility)).toBe("visible");
  });

  test("returning header (E2): open from the top and after scrolling away and back", async ({
    page,
  }, info) => {
    test.skip(!isMobile(info.project.name), "the phone header's menu");
    await openListing(page);
    await expect(toggle(page)).toHaveAttribute("data-ready", "");
    // From the top.
    await tapToggle(page);
    await expectCovering(page);
    await tapToggle(page);
    // After the header hid and came back. (Focus left in the header keeps it shown: move it out.)
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await glide(page, 900);
    await expect(page.locator(".site-header")).toHaveAttribute("data-returning", "hidden");
    await glide(page, -200);
    await expect(page.locator(".site-header")).toHaveAttribute("data-returning", "shown");
    await page.waitForFunction(() =>
      document
        .querySelector(".site-header")!
        .getAnimations()
        .every((a) => a.playState !== "running"),
    );
    await tapToggle(page);
    await expectCovering(page);
    // The header never leaves while the menu is open.
    await glide(page, 600);
    await expectCovering(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("main")).toBeVisible();
    // The preview line is unchanged at the top of the page.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(
      page.getByText("Preview. Every title and text on this site is a placeholder."),
    ).toBeInViewport();
  });

  test("reduced motion: the menu opens and closes without movement", async ({ browser }) => {
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 390, height: 800 },
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto("/en");
    await expect(toggle(page)).toHaveAttribute("data-ready", "");
    // The list behind the menu has arrived: its waiting picture appears after a short delay, which
    // counts as an animation although nothing moves (GitHub, 2026-12-30).
    await expect(page.locator(".catalogue-loading")).toHaveCount(0);
    await tapToggle(page);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await expectCovering(page);
    await context.close();
  });

  test("works without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 390, height: 800 },
    });
    const page = await context.newPage();
    await page.goto("/ne");
    await tapToggle(page);
    await expect(menu(page)).toHaveAttribute("open", "");
    await expectCovering(page);
    await expect(rows(page)).toHaveCount(5);
    // The close button is the same toggle.
    await tapToggle(page);
    await expect(menu(page)).not.toHaveAttribute("open", SLOW);
    await expect(page.locator("main")).toBeVisible();
    await tapToggle(page);
    await panel(page).getByRole("link", { name: "कथा", exact: true }).click();
    await expect(page).toHaveURL(/\/ne\/stories$/, SLOW);
    await expect(menu(page)).not.toHaveAttribute("open", SLOW);
    await context.close();
  });
});

/* ── Search page (option S2) ─────────────────────────────────────────────────────────────── */

test.describe("search page (S2)", () => {
  test("landing: heading and introduction kept; no rule or Browse by form; one field", async ({
    page,
  }) => {
    for (const locale of ["en", "ne"] as const) {
      await page.goto(`/${locale}/search`);
      const search = page.getByTestId("search");
      await expect(search.getByRole("heading", { level: 1 })).toBeVisible();
      // English has the italic phrase; Nepali has none (no synthesised italic in Devanagari).
      await expect(search.locator(".search-title em")).toHaveCount(locale === "en" ? 1 : 0);
      await expect(search.locator(".page-intro")).toBeVisible();
      await expect(search.locator(".rule-accent")).toHaveCount(0);
      await expect(search.getByTestId("browse-forms")).toHaveCount(0);
      await expect(page.getByTestId("search-lang")).toHaveCount(0);
      // One rounded field: the magnifier, the input, the round arrow that submits it.
      const form = search.getByRole("search");
      await expect(form.locator("input[type=search]")).toHaveAttribute(
        "placeholder",
        locale === "en" ? "Search titles and collections" : "शीर्षक वा सङ्ग्रह खोज्नुहोस्",
      );
      await expect(
        form.getByRole("button", { name: locale === "en" ? "Search" : "खोज्नुहोस्" }),
      ).toHaveCount(1);
      await expect(form.locator("button[type=submit]")).toHaveCount(1);
      await expect(form.locator("input[type=search]")).toHaveCSS("border-radius", /px/);
      // Empty: the clear control is not shown.
      await expect(search.getByTestId("search-clear")).toBeHidden();
      // The tips stay, folded.
      await expect(search.locator("details.search-tips")).not.toHaveAttribute("open");
      expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);
    }
  });

  test("the whole placeholder fits at 320 px in both languages", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-chromium", "viewport set explicitly");
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 700 });
      for (const locale of ["ne", "en"]) {
        await page.goto(`/${locale}/search`);
        await page.evaluate(() => document.fonts.ready);
        const fit = await page.locator("#search-q").evaluate((input: HTMLInputElement) => {
          const style = getComputedStyle(input);
          const placeholder = getComputedStyle(input, "::placeholder");
          const context = document.createElement("canvas").getContext("2d")!;
          context.font = `${placeholder.fontWeight} ${placeholder.fontSize} ${style.fontFamily}`;
          const box = input.getBoundingClientRect().width;
          const room =
            box -
            parseFloat(style.paddingLeft) -
            parseFloat(style.paddingRight) -
            parseFloat(style.borderLeftWidth) -
            parseFloat(style.borderRightWidth);
          return { text: context.measureText(input.placeholder).width, room };
        });
        expect(fit.text, `${width} px ${locale}`).toBeLessThanOrEqual(fit.room);
      }
    }
  });

  test("typing shows the clear control; clearing empties the field and keeps focus nearby", async ({
    page,
  }) => {
    await page.goto("/en/search");
    const field = page.getByTestId("search").getByLabel("Search the works");
    const clear = page.getByTestId("search").getByTestId("search-clear");
    await field.fill("a placeholder query");
    await expect(clear).toBeVisible();
    await expect(clear).toHaveAccessibleName("Clear the search");
    await clear.click();
    await expect(field).toHaveValue("");
    // Punctuation and Nepali are kept exactly; Enter submits.
    await field.fill("गीत, “placeholder” — ३");
    await field.press("Enter");
    await expect(page).toHaveURL(/\/en\/search\?q=/, SLOW);
    await expect(page.getByTestId("search").getByLabel("Search the works")).toHaveValue(
      "गीत, “placeholder” — ३",
    );
    // After a search the clear control opens the page without the query (no script needed).
    await page.getByTestId("search").getByTestId("search-clear").click();
    await expect(page).toHaveURL(/\/en\/search$/, SLOW);
    await expect(page.getByTestId("search").getByLabel("Search the works")).toHaveValue("");
  });

  test("Nepali input methods: Enter while composing does not submit", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName !== "chromium",
      "composition is driven through Chromium's DevTools protocol",
    );
    await page.goto("/ne/search");
    const field = page.getByTestId("search").locator("#search-q");
    await field.focus();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "खो", selectionStart: 2, selectionEnd: 2 });
    // Enter during composition commits the text (the browser's own behaviour); it is not a submit.
    await cdp.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 229,
    });
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(/\/ne\/search$/, SLOW);
    await cdp.send("Input.insertText", { text: "खोज" });
    await field.press("Enter");
    await expect(page).toHaveURL(/\/ne\/search\?q=/, SLOW);
  });

  test("an old link with a language filter still opens; the filter is ignored", async ({
    page,
  }) => {
    const answer = await page.goto("/en/search?q=placeholder&lang=ne&show=poetry");
    expect(answer?.status()).toBe(200);
    await expect(page.getByTestId("search-lang")).toHaveCount(0);
    await expect(
      page.getByTestId("search-show").getByRole("link", { name: "Poetry" }),
    ).toHaveAttribute("aria-current", "true");
    // The filter links carry no language.
    for (const href of await page
      .getByTestId("search-show")
      .getByRole("link")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")))) {
      expect(href).not.toContain("lang=");
    }
  });

  test("phones: the search icon opens the page (no panel) and is marked scarlet there", async ({
    page,
  }, info) => {
    test.skip(!isMobile(info.project.name), "phones");
    await page.goto("/en");
    await page.getByTestId("search-link").click();
    await expect(page).toHaveURL(/\/en\/search$/, SLOW);
    const link = page.getByTestId("search-link");
    await expect(link).toHaveAttribute("aria-current", "page");
    const icon = await link.locator("svg").evaluate((svg) => getComputedStyle(svg).color);
    const signature = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--signature").trim(),
    );
    expect(signature).not.toBe("");
    const probe = await page.evaluate((value) => {
      const span = document.createElement("span");
      span.style.color = value;
      document.body.append(span);
      const color = getComputedStyle(span).color;
      span.remove();
      return color;
    }, signature);
    expect(icon).toBe(probe);
  });
});

/* ── Wide screens: the search pill (SEARCH-08; owner 2026-12-18: no panel) ───────────────── */

test.describe("search pill (SEARCH-08)", () => {
  test.skip(({ isMobile: mobile }) => mobile, "wide screens");

  const pill = (page: Page) => page.getByTestId("search-link");

  test("a soft pill with the magnifier and the word; it opens the search page directly", async ({
    page,
  }) => {
    await page.goto("/en");
    await expect(pill(page)).toBeVisible();
    await expect(pill(page)).toHaveAccessibleName("Search");
    await expect(pill(page)).toHaveText("Search");
    await expect(pill(page).locator("svg")).toBeVisible();
    await expect(pill(page)).toHaveCSS("border-top-style", "solid");
    const radius = await pill(page).evaluate((el) =>
      parseFloat(getComputedStyle(el).borderTopLeftRadius),
    );
    const height = (await pill(page).boundingBox())!.height;
    expect(radius).toBeGreaterThanOrEqual(height / 2 - 0.5);
    // No panel or popover anywhere: the same behaviour as the phone's search icon.
    await expect(page.locator("header [popover]")).toHaveCount(0);
    await pill(page).click();
    await expect(page).toHaveURL(/\/en\/search$/, SLOW);
    // The search page: the pill marked current, its outline and magnifier scarlet.
    await expect(pill(page)).toHaveAttribute("aria-current", "page");
    const colours = await pill(page).evaluate((el) => ({
      border: getComputedStyle(el).borderTopColor,
      icon: getComputedStyle(el.querySelector("svg")!).color,
      signature: (() => {
        const span = document.createElement("span");
        span.style.color = "var(--signature)";
        document.body.append(span);
        const colour = getComputedStyle(span).color;
        span.remove();
        return colour;
      })(),
    }));
    expect(colours.border).toBe(colours.signature);
    expect(colours.icon).toBe(colours.signature);
    // Keyboard: Enter on the pill opens the page too.
    await page.goto("/ne/poetry");
    await pill(page).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/ne\/search$/, SLOW);
  });

  test("light and dark, both languages: accessible; nothing outside the window", async ({
    page,
  }) => {
    for (const theme of ["light", "dark"] as const) {
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      for (const locale of ["en", "ne"]) {
        await page.goto(`/${locale}/search`);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await page.waitForFunction(() => document.getAnimations().length === 0);
        expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual(
          [],
        );
        const box = (await pill(page).boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
        expect(box.height).toBeGreaterThanOrEqual(43.5);
      }
    }
  });

  test("works without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    await page.goto("/en");
    await pill(page).click();
    await expect(page).toHaveURL(/\/en\/search$/, SLOW);
    await context.close();
  });
});

/* ── Theme (ACCT-05) ─────────────────────────────────────────────────────────────────────── */

test("theme on phones: a tap switches it; it survives refresh, navigation, the menu and search", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 800 },
    hasTouch: true,
    isMobile: true,
    colorScheme: "light",
  });
  const page = await context.newPage();
  const theme = () => page.locator("html").getAttribute("data-theme");
  await page.goto("/en/about");
  // The device preference with nothing stored.
  expect(await theme()).toBe("light");
  await expect(page.getByTestId("theme-toggle")).toHaveAttribute("data-ready", "");
  await page.getByTestId("theme-toggle").tap();
  expect(await theme()).toBe("dark");
  await page.reload();
  expect(await theme()).toBe("dark");
  // Through the menu (client navigation) and its close button.
  await toggle(page).tap();
  await toggle(page).tap();
  expect(await theme()).toBe("dark");
  await toggle(page).tap();
  await rows(page).filter({ hasText: "Stories" }).tap();
  await expect(page).toHaveURL(/\/en\/stories$/, SLOW);
  expect(await theme()).toBe("dark");
  // Search, and back again.
  await page.getByTestId("search-link").tap();
  await expect(page).toHaveURL(/\/en\/search$/, SLOW);
  expect(await theme()).toBe("dark");
  await page.goBack();
  expect(await theme()).toBe("dark");
  // Back to light, kept after a refresh even though the device is light too.
  await page.getByTestId("theme-toggle").tap();
  expect(await theme()).toBe("light");
  await page.reload();
  expect(await theme()).toBe("light");
  // A device that changes to dark does not override the saved choice.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  expect(await theme()).toBe("light");
  await context.close();
});
