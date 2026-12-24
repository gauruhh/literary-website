import { expect, test } from "@playwright/test";

const isMobile = (projectName: string) => projectName.startsWith("mobile");

test.describe("locale routing (FR-19, ADR-017)", () => {
  test("the root redirects to Nepali, ignoring an English browser language", async ({
    browser,
  }) => {
    const context = await browser.newContext({ locale: "en-US" });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/ne$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "ne");
    await context.close();
  });

  test("English pages declare lang=en", async ({ page }) => {
    await page.goto("/en/stories");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1, name: "Stories" })).toBeVisible();
  });

  test("the language switch keeps the current page", async ({ page }) => {
    await page.goto("/ne/poetry");
    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en\/poetry$/);
    await expect(page.getByRole("heading", { level: 1, name: "Poetry" })).toBeVisible();
    await page.getByRole("link", { name: "नेपाली" }).click();
    await expect(page).toHaveURL(/\/ne\/poetry$/);
  });

  test("unknown pages return a localised 404", async ({ page }) => {
    const response = await page.goto("/en/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "This page is not in the catalogue",
    );
  });
});

test.describe("navigation (FR-20)", () => {
  test("reaches every form page and marks the current one", async ({ page }, testInfo) => {
    await page.goto("/en");
    for (const name of ["Poetry", "Stories", "Writings", "Manga"]) {
      if (isMobile(testInfo.project.name)) {
        await page.locator("summary", { hasText: "Contents" }).click();
      }
      const nav = page.getByRole("navigation", { name: "Primary" });
      await nav.getByRole("link", { name, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      if (!isMobile(testInfo.project.name)) {
        await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute(
          "aria-current",
          "page",
        );
      }
    }
  });

  test("mobile contents menu opens, closes with Escape and restores focus", async ({
    page,
  }, testInfo) => {
    test.skip(!isMobile(testInfo.project.name), "mobile only");
    await page.goto("/en");
    const menu = page.locator("header details");
    const toggle = menu.locator("summary");
    // Escape and focus return are enhancements: wait until they are active.
    await expect(toggle).toHaveAttribute("data-ready", "");
    await toggle.click();
    await expect(menu).toHaveAttribute("open", "");
    await expect(
      page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Poetry" }),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.keyboard.press("Escape");
    await expect(menu).not.toHaveAttribute("open");
    await expect(toggle).toBeFocused();
  });

  test("the mobile contents menu works without JavaScript (OI-17)", async ({ browser }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 390, height: 800 },
    });
    const page = await context.newPage();
    await page.goto("/en");
    await page.locator("header summary", { hasText: "Contents" }).click();
    const poetry = page
      .locator("header details nav")
      .getByRole("link", { name: "Poetry", exact: true });
    await expect(poetry).toBeVisible();
    await poetry.click();
    await expect(page).toHaveURL(/\/en\/poetry$/);
    await context.close();
  });

  test("the skip link moves focus to the main content", async ({ page, browserName }) => {
    await page.goto("/en");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    if (browserName === "webkit") {
      // Safari's default: Tab skips links (Option+Tab reaches them), and that setting differs
      // between WebKit builds. Focus the link directly; Enter and the focus move are still tested.
      await skip.focus();
    } else {
      await page.keyboard.press("Tab");
    }
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main#content")).toBeFocused();
  });
});

test.describe("theme (FR-18)", () => {
  test("defaults to the system preference", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "dark" });
    const page = await context.newPage();
    await page.goto("/ne");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await context.close();
  });

  test("the reader's choice persists across reloads and pages", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/en");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    // Wait until the toggle is hydrated; a click before that does nothing (slow engines).
    await expect(page.getByTestId("theme-toggle")).toHaveAttribute("data-ready", "");
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.goto("/en/manga");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("the not-found document keeps the stored theme and reports no script error", async ({
    page,
  }) => {
    // The 404 document is rendered by React in the browser; the theme script must not be
    // re-created there ("Encountered a script tag", ThemeScript.tsx).
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error" && !/status of 404/.test(message.text())) {
        errors.push(message.text());
      }
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    const response = await page.goto("/en/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByTestId("not-found")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(errors).toEqual([]);
  });

  test("the theme is applied before first paint (no flash)", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    let themeAtDomReady: string | undefined;
    page.on("domcontentloaded", async () => {
      themeAtDomReady = await page.evaluate(() => document.documentElement.dataset.theme);
    });
    await page.goto("/en", { waitUntil: "domcontentloaded" });
    await expect.poll(() => themeAtDomReady).toBe("dark");
  });
});

test.describe("literary content", () => {
  // Published works come from the database (Phase 4 R2); this suite runs without one, so it
  // checks the page and its catalogue state. Works, order and privacy are checked with
  // published placeholder works in e2e-auth/publishing.spec.ts.
  test("home shows the masthead and the catalogue, or says it cannot load it", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page
        .getByTestId("catalogue-unavailable")
        .or(page.getByRole("heading", { level: 2, name: "Browse by form" })),
    ).toBeVisible();
    await expect(page.getByTestId("catalogue-loading")).toHaveCount(0);
  });

  test("the preview notice says the site shows placeholders", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("note")).toContainText("placeholder");
  });

  // The poetry page's placeholder typesetting specimen was development material and is not in
  // the approved catalogue design (P7-4). Verse fidelity is tested where readers meet verse,
  // with published placeholder works in all three browsers: e2e-auth/verse-paste.spec.ts
  // (white-space pre-wrap, indentation, line breaks) and e2e-auth/site-pages.spec.ts
  // (the poetry feature's opening lines).
});

test.describe("responsive layout (FR-20)", () => {
  for (const path of [
    "/ne",
    "/en",
    "/ne/poetry",
    "/en/stories",
    "/ne/writings",
    "/en/manga",
    "/ne/collections",
    "/en/latest",
  ]) {
    test(`${path} has no horizontal overflow`, async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

/**
 * The compact header (Phase 7 P7-3, approved specimens): every control inside the window and a
 * 44 px target at every width from 320 px; the four forms inline from 64rem (1024 px), the
 * Contents menu below it; the language switch compact (ने / EN) with the full names as names.
 */
test.describe("header (P7-3)", () => {
  for (const width of [320, 360, 390, 440, 768, 820, 1024, 1280, 1920]) {
    test(`at ${width} px: compact, complete, nothing outside the window`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop-chromium", "viewport set explicitly");
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/ne", "/en/poetry"]) {
        await page.goto(path);
        const header = page.getByRole("banner");
        const wide = width >= 1024;
        await expect(header.getByRole("link", { name: /Untitled|शीर्षक बाँकी/ })).toBeVisible();
        // E3 (SEARCH-08): the same link to the search page everywhere; from 64rem it is drawn as
        // a pill with the word (owner 2026-12-18: no panel).
        await expect(page.getByTestId("search-link")).toBeVisible();
        await expect(page.getByTestId("theme-toggle")).toBeVisible();
        await expect(page.getByTestId("account-link")).toBeVisible();
        await expect(header.getByRole("link", { name: "English" })).toBeVisible();
        await expect(header.getByRole("link", { name: "नेपाली" })).toBeVisible();
        await expect(header.locator(".site-nav")).toBeVisible({ visible: wide });
        await expect(header.locator("summary")).toBeVisible({ visible: !wide });
        const report = await page.evaluate(() => {
          const viewport = document.documentElement.clientWidth;
          const controls = [
            ...document.querySelectorAll<HTMLElement>(
              "header .site-logo, header .site-tool, header .site-nav a",
            ),
          ].filter((element) => element.offsetParent !== null);
          return {
            overflow: document.documentElement.scrollWidth - viewport,
            outside: controls
              .map((element) => element.getBoundingClientRect())
              .filter((box) => box.left < 0 || box.right > viewport + 0.5).length,
            small: controls
              .filter((element) => !element.closest(".site-nav"))
              .map((element) => element.getBoundingClientRect())
              .filter((box) => Math.min(box.width, box.height) < 43.5).length,
            height: document.querySelector("header")!.getBoundingClientRect().height,
          };
        });
        expect(report.overflow, `${path} overflow`).toBeLessThanOrEqual(0);
        expect(report.outside, `${path} controls outside the window`).toBe(0);
        expect(report.small, `${path} targets under 44 px`).toBe(0);
        // Compact: one row (56 px on phones, 72 px from 1024 px, plus the rule).
        expect(report.height, `${path} header height`).toBeLessThanOrEqual(wide ? 74 : 58);
      }
      if (width < 1024) {
        // The menu (E3, NAV-02): full screen, the four forms and Collections and Series, closed
        // by its own close button (the menu covers the page, so there is no "outside").
        const menu = page.locator("header details");
        await expect(menu.locator("summary")).toHaveAttribute("data-ready", "");
        await menu.locator("summary").click();
        const links = page.locator("header details nav li a");
        await expect(links).toHaveCount(5);
        await menu.locator("summary").click();
        await expect(menu).not.toHaveAttribute("open");
      }
    });
  }
});

/**
 * Page widths (Phase 4 R2, hybrid full-width layout): header, hero and footer reach the window's
 * edges (with the gutter), listings stay wide on every screen, nothing overflows horizontally
 * from a phone to an ultrawide display. Reading columns are checked with published works in
 * e2e-auth/publishing.spec.ts.
 */
test.describe("page widths (Phase 4 R2)", () => {
  const GUTTER_MAX = 48; // --gutter: clamp(1rem, …, 3rem)
  const WIDE_MAX = 2560; // --width-wide: 160rem

  for (const width of [320, 360, 768, 1280, 1920, 3440]) {
    test(`at ${width} px: full-width chrome, wide listings, no horizontal overflow`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop-chromium", "viewport set explicitly");
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/en", "/ne/poetry", "/en/manga", "/en/no-such-page"]) {
        await page.goto(path);
        // The not-found document is rendered in the browser: measure once it is there.
        if (path.includes("no-such")) await expect(page.getByTestId("not-found")).toBeVisible();
        await expect(page.locator("body > header, header").first()).toBeVisible();
        const box = await page.evaluate(() => {
          const rect = (selector: string) =>
            document.querySelector(selector)?.getBoundingClientRect();
          return {
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            viewport: document.documentElement.clientWidth,
            header: rect("body > header > div")?.width ?? rect("header > div")?.width ?? 0,
            footer: rect("footer > div")?.width ?? 0,
            wide: rect("main .layout-wide")?.width ?? null,
            hero: rect("main .layout-full")?.width ?? null,
          };
        });
        expect(box.overflow, `${path} overflow`).toBeLessThanOrEqual(0);
        expect(box.header, `${path} header`).toBeGreaterThanOrEqual(box.viewport - 1);
        expect(box.footer, `${path} footer`).toBeGreaterThanOrEqual(box.viewport - 1);
        if (path === "/en") expect(box.hero, "hero").toBeGreaterThanOrEqual(box.viewport - 1);
        if (box.wide !== null) {
          // Edge to edge up to the cap; beyond it, centred with the cap's width.
          const expected = Math.min(box.viewport, WIDE_MAX + 2 * GUTTER_MAX);
          expect(box.wide, `${path} listing width`).toBeGreaterThanOrEqual(expected - 1);
        }
      }
    });
  }
});

test.describe("security headers (SR-11, ST-14)", () => {
  test("are present on public pages", async ({ request }) => {
    const response = await request.get("/ne");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-powered-by"]).toBeUndefined();
    expect(headers["content-security-policy"]).not.toContain("'unsafe-eval'");
  });

  test("are not HTTPS-only on a plain-HTTP server", async ({ request, baseURL }) => {
    // The E2E server is a production build on http://127.0.0.1. HSTS and
    // upgrade-insecure-requests belong only to HTTPS deployments (unit-tested in
    // src/lib/security/headers.test.ts); sent here, WebKit loaded no CSS or JS (CI run
    // 46859430099).
    expect(baseURL).toMatch(/^http:\/\//);
    const headers = (await request.get("/ne")).headers();
    expect(headers["strict-transport-security"]).toBeUndefined();
    expect(headers["content-security-policy"]).not.toContain("upgrade-insecure-requests");
  });
});

test.describe("search metadata (Phase 4 R5)", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "markup only: one browser");

  test("each page names itself as canonical and links both languages", async ({ page }) => {
    for (const [path, canonical] of [
      ["/ne", "/ne"],
      ["/en/poetry", "/en/poetry"],
      ["/ne/manga", "/ne/manga"],
    ]) {
      await page.goto(path!);
      const head = page.locator("head");
      await expect(head.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        new RegExp(`${canonical}$`),
      );
      const tail = path!.slice(3);
      await expect(head.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
        "href",
        new RegExp(`/en${tail}$`),
      );
      await expect(head.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute(
        "href",
        new RegExp(`/ne${tail}$`),
      );
      // The preview stays out of search engines.
      await expect(head.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      // One static sharing image for V1 (owner decision 2026-12-10; final image in Phase 7).
      const image = await head.locator('meta[property="og:image"]').getAttribute("content");
      expect(image).toMatch(/\/opengraph-image\.png/);
      const served = await page.request.get(new URL(image!, page.url()).pathname);
      expect(served.status()).toBe(200);
      expect(served.headers()["content-type"]).toBe("image/png");
    }
  });

  test("robots.txt keeps crawlers out during the preview; the sitemap lists both languages", async ({
    request,
  }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toMatch(/Disallow: \/\s/);
    expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain("/ne/poetry</loc>");
    expect(xml).toMatch(/hreflang="en" href="[^"]*\/en\/poetry"/);
  });
});
