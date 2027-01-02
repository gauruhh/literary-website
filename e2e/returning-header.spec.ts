import { expect, test, type Page } from "@playwright/test";

/**
 * The returning header (HDR-01, P7-5 E2; on every reader page since the owner's decision of
 * 2026-12-28, which replaces "listing pages only").
 * Local pages have no database, so the catalogues are short: each test adds a labelled TEST
 * SPACER (with a few links and an anchor) to the main area to give room to scroll. The same
 * behaviour on real listing pages is checked in e2e-auth/reading.spec.ts.
 */

const isMobile = (projectName: string) => projectName.startsWith("mobile");

async function room(page: Page) {
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.setAttribute("data-test-spacer", "");
    spacer.style.cssText = "padding:1rem;font:14px sans-serif";
    const block = (text: string) => {
      const p = document.createElement("p");
      p.style.height = "600px";
      p.textContent = text;
      return p;
    };
    const link = (n: number) => {
      const a = document.createElement("a");
      a.href = `#spacer-link-${n}`;
      a.id = `spacer-link-${n}`;
      a.textContent = `[test link ${n}]`;
      a.style.display = "block";
      a.style.margin = "300px 0";
      return a;
    };
    spacer.append(block("[TEST SPACER]"), link(1), link(2));
    const target = document.createElement("h2");
    target.id = "spacer-anchor";
    target.textContent = "[test anchor]";
    spacer.append(target, block("[TEST SPACER]"), link(3), block("[TEST SPACER]"));
    document.querySelector("#content")!.append(spacer);
  });
}

/** Scroll by `dy` in steps, one animation frame apart (like a wheel or a finger). */
async function glide(page: Page, dy: number, step = 40) {
  await page.evaluate(
    async ([dy, step]) => {
      const sign = Math.sign(dy);
      for (let done = 0; done < Math.abs(dy); done += step) {
        window.scrollBy(0, sign * Math.min(step, Math.abs(dy) - done));
        await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      }
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    },
    [dy, step] as const,
  );
}

const header = (page: Page) => page.locator(".site-header");
const stateOf = (page: Page) => header(page).getAttribute("data-returning");
/** Waits until the page has stopped scrolling (3 frames without movement; at most 3 s). */
async function scrollStopped(page: Page) {
  await page.evaluate(async () => {
    let still = 0;
    let last = window.scrollY;
    const started = performance.now();
    while (still < 3 && performance.now() - started < 3000) {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      still = window.scrollY === last ? still + 1 : 0;
      last = window.scrollY;
    }
  });
}
/** Waits until the header's slide (if any) has finished. */
async function settled(page: Page) {
  await header(page).evaluate(async (el) => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    await Promise.all(el.getAnimations().map((animation) => animation.finished));
  });
}
/** The header's bottom edge in the window once any movement has finished. */
async function headerBottom(page: Page) {
  await settled(page);
  return header(page).evaluate((el) => el.getBoundingClientRect().bottom);
}

async function openListing(page: Page, path = "/en/poetry") {
  await page.goto(path);
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
  // Locally the catalogue has no database: wait until its notice is final, so the page below
  // the header no longer changes height during a test.
  await expect(page.getByTestId("catalogue-loading")).toHaveCount(0, { timeout: 15_000 });
  await room(page);
}

test("1-3: visible on opening; hides after a deliberate scroll down, returns after one up", async ({
  page,
}) => {
  await openListing(page);
  expect(await header(page).evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
  expect(await headerBottom(page)).toBeGreaterThan(0);
  await glide(page, 600);
  await expect.poll(() => stateOf(page)).toBe("hidden");
  expect(await headerBottom(page)).toBeLessThanOrEqual(0);
  await glide(page, -40);
  await expect.poll(() => stateOf(page)).toBe("shown");
  await settled(page);
  expect(await header(page).evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
});

test("4 and 6: small or alternating movements change nothing (no flicker)", async ({ page }) => {
  await openListing(page);
  await glide(page, 600);
  await expect.poll(() => stateOf(page)).toBe("hidden");
  await page.evaluate(() => {
    (window as unknown as { changes: number }).changes = 0;
    new MutationObserver((records) => {
      (window as unknown as { changes: number }).changes += records.length;
    }).observe(document.querySelector(".site-header")!, {
      attributes: true,
      attributeFilter: ["data-returning"],
    });
  });
  // Below the 12 px threshold, then quick alternating moves of 10 px.
  await glide(page, -8, 4);
  for (let i = 0; i < 6; i++) {
    await glide(page, 10, 10);
    await glide(page, -10, 10);
  }
  expect(await page.evaluate(() => (window as unknown as { changes: number }).changes)).toBe(0);
  expect(await stateOf(page)).toBe("hidden");
  // Shown, then 8 px down: still shown.
  await glide(page, -40);
  await expect.poll(() => stateOf(page)).toBe("shown");
  await glide(page, 8, 4);
  expect(await stateOf(page)).toBe("shown");
});

test("5: at the top of the page the header is always shown, in its own place", async ({ page }) => {
  await openListing(page);
  await glide(page, 600);
  await expect.poll(() => stateOf(page)).toBe("hidden");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => stateOf(page)).toBe("shown");
  await settled(page);
  const previewBottom = await page
    .locator("[role=note]")
    .first()
    .evaluate((el) => el.getBoundingClientRect().bottom);
  const top = await header(page).evaluate((el) => el.getBoundingClientRect().top);
  expect(Math.abs(top - previewBottom)).toBeLessThan(1);
});

test("7: focus inside the header keeps it shown while the page scrolls", async ({ page }) => {
  await openListing(page);
  await page.getByTestId("site-logo").focus();
  await glide(page, 600);
  expect(await stateOf(page)).toBe("shown");
  expect(await headerBottom(page)).toBeGreaterThan(0);
});

test("8: Tab or Shift+Tab into a hidden header shows it at once and the page stays still", async ({
  page,
}) => {
  await openListing(page);
  // The first control below the header, whatever the list shows: works, "Try again" or nothing.
  await page
    .locator("#content")
    .locator("a[href], button, input, summary")
    .filter({ visible: true })
    .first()
    .evaluate((element) => element.setAttribute("data-after-header", ""));
  for (const [key, from] of [
    ["Shift+Tab", "[data-after-header]"],
    ["Tab", "a[href='#content']"],
  ] as const) {
    await page.evaluate(() => window.scrollTo(0, 900));
    await glide(page, 100);
    await expect.poll(() => stateOf(page)).toBe("hidden");
    await scrollStopped(page);
    const y = await page.evaluate(() => window.scrollY);
    // The element just after (Shift+Tab) or just before (Tab) the header, without scrolling.
    await page.evaluate(
      (selector) => document.querySelector<HTMLElement>(selector)!.focus({ preventScroll: true }),
      from,
    );
    expect(await stateOf(page)).toBe("hidden");
    await page.keyboard.press(key);
    expect(await page.evaluate(() => !!document.activeElement?.closest(".site-header")), key).toBe(
      true,
    );
    // At once: no transform and no slide in progress.
    expect(await header(page).evaluate((el) => getComputedStyle(el).translate), key).toBe("none");
    await scrollStopped(page);
    // The reader keeps their place: the page did not move.
    expect(await page.evaluate(() => window.scrollY), key).toBe(y);
    const focused = await page.evaluate(() =>
      document.activeElement!.getBoundingClientRect().toJSON(),
    );
    expect(focused.top, key).toBeGreaterThanOrEqual(0);
    expect(focused.bottom, key).toBeLessThanOrEqual(await page.evaluate(() => window.innerHeight));
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  }
});

test("9: an open phone menu keeps the header in view", async ({ page }, info) => {
  test.skip(!isMobile(info.project.name), "The menu is the phone header's");
  await openListing(page);
  await page.locator(".site-menu > summary").click();
  await expect(page.locator(".site-menu-panel")).toBeVisible();
  await glide(page, 600);
  expect(await headerBottom(page)).toBeGreaterThan(0);
  await expect(page.locator(".site-menu-panel")).toBeInViewport();
});

test("10: Back to top from a hidden header: the true top, the header shown, focus continues there", async ({
  page,
}) => {
  await openListing(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await glide(page, 100);
  await expect.poll(() => stateOf(page)).toBe("hidden");
  const top = page.getByTestId("back-to-top");
  await top.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(() => stateOf(page)).toBe("shown");
  expect(await header(page).evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
  expect(await headerBottom(page)).toBeGreaterThan(0);
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest(".site-header"))).toBe(true);
});

test("10b: Back to top by mouse or touch, a history entry like any link; modified clicks leave this page still", async ({
  page,
}, info) => {
  const phone = isMobile(info.project.name);
  await openListing(page);
  const toBottom = async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await glide(page, 100);
    await expect.poll(() => stateOf(page)).toBe("hidden");
    await scrollStopped(page);
  };
  const link = page.getByTestId("back-to-top");
  // Modified clicks open a new tab or window: this page does not move (desktop pointers).
  if (!phone) {
    for (const modifiers of [["ControlOrMeta"], ["Shift"]] as const) {
      await toBottom();
      const y = await page.evaluate(() => window.scrollY);
      const opened = page
        .context()
        .waitForEvent("page", { timeout: 3000 })
        .catch(() => null);
      await link.click({ modifiers: [...modifiers] });
      const other = await opened;
      await other?.close();
      await scrollStopped(page);
      expect(await page.evaluate(() => window.scrollY), modifiers.join("+")).toBe(y);
    }
    // A middle click (another tab) neither.
    await toBottom();
    const y = await page.evaluate(() => window.scrollY);
    const opened = page
      .context()
      .waitForEvent("page", { timeout: 3000 })
      .catch(() => null);
    await link.click({ button: "middle" });
    await (await opened)?.close();
    await scrollStopped(page);
    expect(await page.evaluate(() => window.scrollY), "middle click").toBe(y);
  }
  // A plain activation: a tap on phones, a click with the mouse on desktop.
  await toBottom();
  const entries = await page.evaluate(() => history.length);
  if (phone) await link.tap();
  else await link.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page).toHaveURL(/#top$/);
  expect(await page.evaluate(() => history.length)).toBe(entries + 1);
  await expect.poll(() => stateOf(page)).toBe("shown");
  // At the very top, above the preview line.
  const preview = await page
    .locator("[role=note]")
    .first()
    .evaluate((el) => el.getBoundingClientRect().top);
  expect(preview).toBeGreaterThanOrEqual(0);
});

/** Scrolls well down the page; the header must then slide away. */
async function hidesAgain(page: Page, label: string) {
  await glide(page, 800);
  await expect.poll(() => stateOf(page), { message: label }).toBe("hidden");
  expect(await headerBottom(page), label).toBeLessThanOrEqual(0);
}
async function backToTop(page: Page, how: "pointer" | "keyboard", phone: boolean) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await glide(page, 100);
  await expect.poll(() => stateOf(page)).toBe("hidden");
  const link = page.getByTestId("back-to-top");
  if (how === "keyboard") {
    await link.focus();
    await page.keyboard.press("Enter");
  } else if (phone) await link.tap();
  else await link.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(() => stateOf(page)).toBe("shown");
}

test("10c: after Back to top the header returns to normal: scrolling down hides it, every time", async ({
  page,
}, info) => {
  // Owner's observation (2026-12-24): after Back to top the header stayed shown for good, because
  // the header itself (the #top target) kept focus. Only keyboard focus on a control keeps it.
  const phone = isMobile(info.project.name);
  await openListing(page);
  await hidesAgain(page, "normal scrolling");
  for (const round of [1, 2, 3]) {
    await backToTop(page, "pointer", phone);
    await hidesAgain(page, `after Back to top by ${phone ? "tap" : "mouse"}, round ${round}`);
    // And it still returns after a deliberate scroll up.
    await glide(page, -100);
    await expect.poll(() => stateOf(page)).toBe("shown");
  }
  await backToTop(page, "keyboard", phone);
  await hidesAgain(page, "after Back to top by keyboard");
  // Keyboard protection is unchanged: Tab into the hidden header shows it, and while a header
  // control has keyboard focus, scrolling never hides it.
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest(".site-header"))).toBe(true);
  await expect.poll(() => stateOf(page)).toBe("shown");
  await glide(page, 800);
  expect(await stateOf(page)).toBe("shown");
  expect(await headerBottom(page)).toBeGreaterThan(0);
});

test("10c-2: a long jump down right after Back to top hides it too", async ({ page }) => {
  // Back to top is a navigation of its own; it was taken for the browser's Back, after which the
  // header stays (found 2026-12-29).
  await openListing(page);
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect.poll(() => stateOf(page)).toBe("hidden");
  await page.evaluate(async () => {
    document.querySelector<HTMLElement>("[data-testid=back-to-top]")!.click();
    await new Promise((resolve) => setTimeout(resolve, 150));
    window.scrollTo(0, 900);
  });
  await expect.poll(() => stateOf(page)).toBe("hidden");
});

test("10c-3: part-way down, the header's links work by click and by tap, in Safari too", async ({
  page,
}, info) => {
  // Safari focuses the header, not the link, when a link is pressed; the page then jumped to the
  // top under the finger and the press was lost (found 2026-12-29).
  for (const how of ["click", "tap"] as const) {
    if (how === "tap" && !isMobile(info.project.name)) continue;
    await openListing(page);
    await glide(page, 600);
    await expect.poll(() => stateOf(page)).toBe("hidden");
    await glide(page, -60);
    await expect.poll(() => stateOf(page)).toBe("shown");
    await settled(page);
    await page.getByTestId("site-logo")[how]();
    await expect(page, how).toHaveURL(/\/en$/);
  }
});

test("10d: navigating by header links, footer links and Back to top leaves the header behaving normally", async ({
  page,
}, info) => {
  // Five catalogue pages in a row, each waiting for its local notice: a long journey.
  test.slow();
  const phone = isMobile(info.project.name);
  const viaHeader = async (path: string) => {
    if (phone) {
      await page.locator(".site-menu > summary").tap();
      await page.locator(`.site-menu-panel a[href='${path}']`).tap();
    } else await page.locator(`header nav a[href='${path}']`).first().click();
    await page.waitForURL(new RegExp(`${path}$`));
  };
  const viaFooter = async (path: string) => {
    const link = page.locator(`footer a[href='${path}']`).first();
    await link.scrollIntoViewIfNeeded();
    if (phone) await link.tap();
    else await link.click();
    await page.waitForURL(new RegExp(`${path}$`));
  };
  const arrived = async () => {
    await expect(header(page)).toHaveAttribute("data-returning", "shown");
    await expect(page.getByTestId("catalogue-loading")).toHaveCount(0, { timeout: 15_000 });
    await room(page);
  };
  // Direct load, Back to top, then a header link (client-side): WebKit keeps the header's own
  // focus after a click, Chromium and Firefox focus the clicked link; neither may pin it.
  await openListing(page);
  await backToTop(page, "pointer", phone);
  await viaHeader("/en/stories");
  await arrived();
  await hidesAgain(page, "after a header link");
  await viaHeader("/en/writings");
  await arrived();
  await hidesAgain(page, "after a second header link");
  await viaFooter("/en/poetry");
  await arrived();
  await hidesAgain(page, "after a footer link");
  await backToTop(page, "pointer", phone);
  await viaFooter("/en/manga");
  await arrived();
  await hidesAgain(page, "after Back to top and a footer link");
  // A header link followed by keyboard: focus stays on that link, so the header stays in view.
  if (!phone) {
    const link = page.locator("header nav a[href='/en/stories']").first();
    // Real Tab presses: focus set by a script after mouse use is not keyboard focus in Firefox.
    await page.getByTestId("site-logo").focus();
    for (let i = 0; i < 4 && !(await link.evaluate((el) => el === document.activeElement)); i += 1)
      await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/en\/stories$/);
    await arrived();
    await expect(link).toBeFocused();
    await glide(page, 800);
    expect(await stateOf(page), "keyboard focus on a header link").toBe("shown");
    expect(await headerBottom(page)).toBeGreaterThan(0);
  }
});

test("11-12: skip link, anchors and focus scrolling are never under the header", async ({
  page,
}) => {
  await openListing(page);
  // Skip to content.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("#content")).toBeFocused();
  // Far down, then an anchor above: the page scrolls up (the header returns) and the target
  // stops below the header.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await glide(page, 100);
  await page.evaluate(() => (window.location.hash = "spacer-anchor"));
  await scrollStopped(page);
  const below = async (selector: string) => {
    const bottom = await headerBottom(page);
    const top = await page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);
    return top >= Math.max(bottom, 0) - 0.5;
  };
  expect(await below("#spacer-anchor")).toBe(true);
  // Keyboard focus moving up the page scrolls the focused link into view, below the header.
  await page.locator("#spacer-link-3").focus();
  await page.keyboard.press("Shift+Tab");
  await scrollStopped(page);
  await page.keyboard.press("Shift+Tab");
  await scrollStopped(page);
  await expect(page.locator("#spacer-link-1")).toBeFocused();
  expect(await below("#spacer-link-1")).toBe(true);
});

test("13: resizing and turning the screen keep a consistent header", async ({ page }) => {
  await openListing(page);
  await glide(page, 600);
  await expect.poll(() => stateOf(page)).toBe("hidden");
  const before = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--returning-header"),
  );
  await page.setViewportSize({ width: 844, height: 390 });
  await page.setViewportSize({ width: 390, height: 844 });
  await glide(page, -40);
  await expect.poll(() => stateOf(page)).toBe("shown");
  await settled(page);
  expect(await header(page).evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
  const after = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--returning-header"),
  );
  expect(after).toMatch(/^\d+px$/);
  expect(before).toMatch(/^\d+px$/);
});

test("14-15: client navigation between pages; history and scroll restoration", async ({ page }) => {
  await page.goto("/en/about");
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
  // Hidden on one page, shown when the next one opens (the logo, client-side).
  await room(page);
  await glide(page, 600);
  await expect(header(page)).toHaveAttribute("data-returning", "hidden");
  await glide(page, -40);
  await page.getByTestId("site-logo").click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/about$/);
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
  // Forward again: shown at opening, whatever the scroll position.
  await page.goForward();
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
  // Reload a listing page part-way down: the header is shown when the page opens.
  await room(page);
  await glide(page, 300);
  await page.reload();
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
});

test("16: with reduced motion the header shows and hides without movement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openListing(page);
  expect(
    parseFloat(await header(page).evaluate((el) => getComputedStyle(el).transitionDuration)),
  ).toBeLessThan(0.001);
  await glide(page, 600);
  await expect.poll(() => stateOf(page)).toBe("hidden");
  expect(
    await header(page).evaluate((el) => el.getBoundingClientRect().bottom),
  ).toBeLessThanOrEqual(0);
});

test("17: no layout shift from the header, opening or scrolling", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { shift: number }).shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceEntry[] & { value: number }[]) {
        (window as unknown as { shift: number }).shift += (
          entry as unknown as { value: number }
        ).value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await openListing(page);
  // From here on: the header's own changes (the local catalogue and the test spacer before
  // this point move the footer, which is not the header's doing).
  await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    (window as unknown as { shift: number }).shift = 0;
  });
  const main = await page.locator("#content").evaluate((el) => el.getBoundingClientRect().top);
  await glide(page, 600);
  await glide(page, -40);
  await page.evaluate(() => window.scrollTo(0, 0));
  await scrollStopped(page);
  await settled(page);
  expect(await page.locator("#content").evaluate((el) => el.getBoundingClientRect().top)).toBe(
    main,
  );
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBe(0);
});

test("trackpad-like wheel steps hide it; tiny jitter does not", async ({ page }, info) => {
  test.skip(isMobile(info.project.name), "A wheel or trackpad");
  await openListing(page);
  await page.mouse.move(600, 500);
  for (let i = 0; i < 60; i++) await page.mouse.wheel(0, 4);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => stateOf(page)).toBe("hidden");
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, -3);
    await page.mouse.wheel(0, 3);
  }
  await scrollStopped(page);
  expect(await stateOf(page)).toBe("hidden");
});

test("without JavaScript the header is the accepted static one and its links work", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/en/poetry");
  await expect(header(page)).not.toHaveAttribute("data-returning", /.*/);
  expect(await header(page).evaluate((el) => getComputedStyle(el).position)).toBe("relative");
  await expect(header(page)).toBeVisible();
  // The header's own logo (E3's phone menu panel carries a second brand mark, closed here).
  await page.getByTestId("site-logo").click();
  await expect(page).toHaveURL(/\/en$/);
  await context.close();
});

test("18: every reader page has the returning header: listings, reading, account, policies, help, missing pages", async ({
  page,
}) => {
  test.setTimeout(180_000);
  for (const path of [
    "/en",
    "/ne/latest",
    "/en/collections",
    "/en/search?q=x",
    "/ne/about",
    "/en/privacy",
    "/ne/terms",
    "/en/help",
    "/ne/help/request",
    "/en/contact",
    "/en/account/sign-in",
    "/ne/account/sign-up",
    "/en/account/forgot-password",
    "/en/no-such-page-e2",
  ]) {
    await page.goto(path);
    await expect(header(page), path).toHaveAttribute("data-returning", "shown");
    await expect(page.getByTestId("catalogue-loading")).toHaveCount(0, { timeout: 15_000 });
    await room(page);
    await glide(page, 600);
    await expect(header(page), path).toHaveAttribute("data-returning", "hidden");
    expect(await headerBottom(page), path).toBeLessThanOrEqual(0);
    await glide(page, -40);
    await expect(header(page), path).toHaveAttribute("data-returning", "shown");
    expect(await headerBottom(page), path).toBeGreaterThan(0);
  }
});

test("19: a page with little to scroll keeps its header still", async ({ page }) => {
  await page.goto("/en/account/sign-in");
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
  // A page only a third of a window longer than the window.
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>("body > *:not(.site-header)"))
      el.style.display = "none";
    const block = document.createElement("div");
    block.style.cssText = `flex: none; height: ${window.innerHeight * 1.3}px`;
    document.body.append(block);
  });
  await glide(page, 300);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  expect(await stateOf(page)).toBe("shown");
});

test("20: the header never comes back over a field that is being typed in", async ({ page }) => {
  await page.goto("/en/account/sign-up");
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
  await room(page);
  const field = page.locator("main input:not([type=hidden])").first();
  await field.click();
  await glide(page, 600);
  await expect(header(page)).toHaveAttribute("data-returning", "hidden");
  // A phone scrolls a little upwards by itself when its keyboard opens: the field is then at the
  // top of the window, where the header would lie.
  await page.evaluate(() => {
    const field = document.activeElement!;
    window.scrollTo(0, window.scrollY + field.getBoundingClientRect().top + 30);
  });
  await glide(page, -26);
  const top = await field.evaluate((el) => el.getBoundingClientRect().top);
  expect(top).toBeLessThan(40);
  expect(await stateOf(page)).toBe("hidden");
  // Further up, with the field clear of it, the header is back.
  await glide(page, -160);
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
});

test("21: moving between pages never starts the behaviour twice", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Listener counts come from the Chrome DevTools protocol");
  const cdp = await page.context().newCDPSession(page);
  // The behaviour listens once for scrolling (window) and for clicks on Back to top (document).
  const scrollListeners = async () => {
    const { result } = await cdp.send("Runtime.evaluate", { expression: "window" });
    const { listeners } = await cdp.send("DOMDebugger.getEventListeners", {
      objectId: result.objectId!,
    });
    return listeners.filter((listener) => listener.type === "scroll").length;
  };
  await page.goto("/en/about");
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
  const first = await scrollListeners();
  expect(first).toBeGreaterThan(0);
  await page.getByTestId("site-logo").click();
  await expect(page).toHaveURL(/\/en$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/about$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/en$/);
  await expect(header(page)).toHaveAttribute("data-returning", "shown");
  expect(await scrollListeners()).toBe(first);
  await room(page);
  await glide(page, 600);
  await expect(header(page)).toHaveAttribute("data-returning", "hidden");
});
