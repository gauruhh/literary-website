import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * The owner's branding (2026-12-28): the name and the original logos, the browser tab, the
 * footer, the pages it links to, and what a search engine or a sharing service reads. Only what
 * needs no published work; the works' own cards are in e2e-auth.
 */
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const LOCALES = ["en", "ne"] as const;

const meta = (page: Page, key: string) =>
  page
    .locator(`head meta[property="${key}"], head meta[name="${key}"]`)
    .first()
    .getAttribute("content");

/** The device changes its theme and the page follows; it does once its switch is ready. */
async function theme(page: Page, colorScheme: "light" | "dark") {
  await expect(page.getByTestId("theme-toggle")).toHaveAttribute("data-ready", "");
  await page.emulateMedia({ colorScheme });
  await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
}

/** Whether every picture that is shown has loaded, and is as wide and as high as drawn. */
const pictures = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((all) =>
    (all as HTMLImageElement[]).map((img) => {
      const box = img.getBoundingClientRect();
      return {
        width: Math.round(box.width),
        height: Math.round(box.height),
        loaded: img.complete && img.naturalWidth > 0,
        // Stretched: the drawn proportions differ from the file's by more than rounding.
        stretched: Math.abs(box.width / box.height - img.naturalWidth / img.naturalHeight) > 0.02,
      };
    }),
  );

test("every tab says the page and Gauruh; the home page only Gauruh", async ({ page }) => {
  // Without a database (CI's public job) a list takes seconds to give up; its tab is there at once.
  test.slow();
  for (const [path, title] of [
    ["/en", "Gauruh"],
    ["/ne", "Gauruh"],
    ["/en/poetry", "Poetry | Gauruh"],
    ["/ne/poetry", "कविता | Gauruh"],
    ["/en/collections", "Collections & series | Gauruh"],
    ["/en/latest", "Recently published | Gauruh"],
    ["/en/about", "About | Gauruh"],
    ["/ne/contact", "सम्पर्क | Gauruh"],
    ["/en/privacy", "Privacy policy | Gauruh"],
    ["/en/terms", "Terms of use | Gauruh"],
    ["/en/account/sign-in", "Sign in | Gauruh"],
    ["/ne/account/sign-up", "खाता बनाउनुहोस् | Gauruh"],
    ["/en/no-such-placeholder", "Page not found | Gauruh"],
  ] as const) {
    await page.goto(path, { waitUntil: "commit" });
    await expect(page, path).toHaveTitle(title);
  }
});

test("the header's smiley: the owner's file, 48 px and 36 px, a full target, the way home", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop-chromium", "viewport set explicitly");
  for (const [width, size] of [
    [1366, 48],
    [820, 36],
    [390, 36],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    for (const locale of LOCALES) {
      await page.goto(`/${locale}/about`);
      const link = page.getByTestId("site-logo");
      await expect(link).toHaveAccessibleName(locale === "en" ? "Gauruh, Home" : "Gauruh, गृहपृष्ठ");
      await expect(link).toHaveAttribute("href", `/${locale}`);
      expect(await pictures(page, "[data-testid=site-logo] img")).toEqual([
        { width: size, height: size, loaded: true, stretched: false },
      ]);
      const box = (await link.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
  }
});

test("the smiley stands above sign-in and registration, 56 px, and on no other account page", async ({
  page,
}) => {
  for (const path of ["/en/account/sign-in", "/ne/account/sign-up"]) {
    await page.goto(path);
    await expect(page.locator(".auth-logo")).toBeVisible();
    expect(await pictures(page, ".auth-logo")).toEqual([
      { width: 56, height: 56, loaded: true, stretched: false },
    ]);
  }
  await page.goto("/en/account/forgot-password");
  await expect(page.locator(".auth-logo")).toHaveCount(0);
});

test("the footer: one signature in both themes, on cream in the dark one; every link leads somewhere", async ({
  page,
}) => {
  test.slow();
  const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Kathmandu" });
  for (const [locale, links] of [
    [
      "en",
      [
        "Poetry",
        "Stories",
        "Writings",
        "Manga",
        "Collections",
        "About",
        "Contact",
        "Help & Support",
        "Privacy policy",
        "Terms of use",
        "Cookie preferences",
      ],
    ],
    [
      "ne",
      [
        "कविता",
        "कथा",
        "लेखन",
        "चित्रकथा",
        "सङ्ग्रह",
        "परिचय",
        "सम्पर्क",
        "सहायता केन्द्र",
        "गोपनीयता नीति",
        "प्रयोगका सर्तहरू",
        "कुकी प्राथमिकताहरू",
      ],
    ],
  ] as const) {
    await page.goto(`/${locale}/about`);
    const footer = page.locator(".site-footer");
    await expect(footer.locator("nav a")).toHaveText([...links]);
    await expect(footer.locator(".site-footer-name")).toHaveText("Gauruh");
    const digits = (text: string) => text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
    expect(digits((await footer.locator(".site-footer-copy").textContent())!)).toBe(
      `© ${year.format(new Date())} Gaurab Subedi. ${locale === "en" ? "All rights reserved." : "सर्वाधिकार सुरक्षित।"}`,
    );
    const drawn: unknown[] = [];
    for (const [colorScheme, behind] of [
      ["light", "rgba(0, 0, 0, 0)"],
      ["dark", "rgb(247, 244, 236)"],
    ] as const) {
      await theme(page, colorScheme);
      const mark = footer.locator(".site-footer-mark");
      await expect(mark).toHaveCSS("background-color", behind);
      await expect(mark).toHaveCSS("border-top-width", "0px");
      const box = (await mark.boundingBox())!;
      expect([Math.round(box.width), Math.round(box.height)]).toEqual([110, 110]);
      await expect(mark.locator("img")).toHaveCSS("filter", "none");
      drawn.push(await pictures(page, ".site-footer-mark img"));
    }
    expect(drawn[0]).toEqual(drawn[1]);
    expect(drawn[0]).toEqual([{ width: 89, height: 72, loaded: true, stretched: false }]);
    const addresses = await footer
      .locator("nav a")
      .evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
    const answers = await Promise.all(
      addresses.map(async (href) => (await page.request.get(href)).status()),
    );
    expect(answers).toEqual(addresses.map(() => 200));
  }
});

test("wide screens: the brand beside two columns of links; phones: one centred column", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop-chromium", "viewport set explicitly");
  const middle = (selector: string) =>
    page.locator(selector).evaluateAll((all) =>
      all.map((el) => {
        const box = el.getBoundingClientRect();
        return { left: box.left, middle: box.left + box.width / 2, top: box.top };
      }),
    );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/about");
  const [brand] = await middle(".site-footer-brand");
  const [explore, information] = await middle(".site-footer-group");
  expect(brand!.left).toBeLessThan(explore!.left);
  expect(explore!.left).toBeLessThan(information!.left);
  expect(explore!.top).toBe(information!.top);
  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const item of await middle(
      ".site-footer-mark, .site-footer-name, .site-footer-tagline, .site-footer nav, .site-footer-copy, .site-footer-top",
    )) {
      expect(Math.abs(item.middle - width / 2), `${width}`).toBeLessThanOrEqual(1);
    }
  }
});

test("home: the name, then the tagline directly beneath it, and no byline", async ({ page }) => {
  for (const [locale, tagline] of [
    ["en", "An independent literary space."],
    ["ne", "एक स्वतन्त्र साहित्यिक स्थान।"],
  ] as const) {
    await page.goto(`/${locale}`);
    const hero = page.locator(".home-hero");
    await expect(hero.getByRole("heading", { level: 1 })).toHaveText("Gauruh");
    await expect(hero.locator("h1 + p")).toHaveText(tagline);
    // It opens the page: no gap above it but the page's own (its layout stays as it was).
    await expect(hero).toHaveCSS("margin-top", "0px");
    await expect(hero).not.toContainText("Gaurab Subedi");
    // The preview still says that its works are placeholders.
    await expect(page.locator("body")).toContainText(
      locale === "en" ? "Preview. Every title" : "पूर्वावलोकन।",
    );
  }
});

test("search and sharing: the longer wording, and a card of the right size", async ({
  page,
  request,
}) => {
  for (const [locale, title, words] of [
    [
      "en",
      "Gauruh — Poetry, Stories, Writings & Manga",
      "An independent literary space by Gaurab Subedi. Explore original poetry, stories, writings and manga in Nepali and English.",
    ],
    ["ne", "Gauruh — कविता, कथा, लेखन र चित्रकथा", "Gaurab Subedi को स्वतन्त्र साहित्यिक स्थान।"],
  ] as const) {
    await page.goto(`/${locale}`);
    expect(await meta(page, "og:title")).toBe(title);
    expect(await meta(page, "og:site_name")).toBe("Gauruh");
    expect(await meta(page, "description")).toContain(words);
    expect(await meta(page, "og:description")).toContain(words);
    expect(await meta(page, "twitter:card")).toBe("summary_large_image");
    const data = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').first().textContent())!,
    ) as Record<string, unknown>;
    expect(data).toMatchObject({ "@type": "WebSite", name: "Gauruh", headline: title });
    const card = await request.get(`/share/${locale}.jpg`);
    expect(card.headers()["content-type"]).toBe("image/jpeg");
    expect(card.headers()["cross-origin-resource-policy"]).toBe("cross-origin");
    await page.goto(`/share/${locale}.jpg`);
    expect(
      await page.evaluate(() => {
        const img = document.querySelector("img")!;
        return [img.naturalWidth, img.naturalHeight];
      }),
    ).toEqual([1200, 630]);
  }
  for (const path of [
    "/share/xx.jpg",
    "/share/works/no-such-placeholder.jpg",
    "/share/works/..%2f.jpg",
  ]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test("a list that cannot be loaded says so in the error screen's look, and tries again", async ({
  page,
}) => {
  test.slow();
  // CI's public job has no database, so this is what a reader would see.
  await page.goto("/en/poetry?show=placeholder");
  const lost = page.getByTestId("catalogue-unavailable");
  const list = page.locator(".catalogue-row, .card, [data-testid=catalogue-empty]").first();
  await expect(lost.or(list)).toBeVisible({ timeout: 30_000 });
  test.skip(await list.isVisible(), "this site has a database");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Poetry");
  await expect(lost.getByRole("heading", { level: 2 })).toHaveText("Something went wrong");
  await Promise.all([
    page.waitForRequest(
      (request) => request.isNavigationRequest() && request.url().endsWith("?show=placeholder"),
    ),
    lost.getByRole("link", { name: "Try again" }).click(),
  ]);
  await expect(page).toHaveURL(/\/en\/poetry\?show=placeholder$/);
});

test("the tab icon is the owner's favicon; the smiley for the emails is public", async ({
  page,
  request,
}) => {
  await page.goto("/en");
  const icons = await page
    .locator('head link[rel="icon"]')
    .evaluateAll((all) => all.map((link) => link.getAttribute("href")!));
  expect(icons.length).toBeGreaterThan(0);
  for (const icon of icons) expect(icon).toMatch(/^\/favicon\.ico/);
  const file = await (await request.get("/favicon.ico")).body();
  // The icon directory lists a 32 px picture.
  const sizes = Array.from({ length: file.readUInt16LE(4) }, (_, i) => file[6 + i * 16]);
  expect(sizes).toContain(32);
  const smiley = await request.get("/brand/gauruh-smiley.png");
  expect(smiley.headers()["content-type"]).toBe("image/png");
  expect(smiley.headers()["cross-origin-resource-policy"]).toBe("cross-origin");
});

test("the new pages: axe-clean in both themes, inside every width", async ({ page, baseURL }) => {
  test.slow();
  // The pages themselves; the cookie banner over them has its own scans (e2e/consent.spec.ts).
  await page.context().addCookies([{ name: "cookie-choice", value: "essential", url: baseURL! }]);
  for (const locale of LOCALES) {
    for (const name of ["about", "contact", "privacy", "terms", "help"]) {
      await page.goto(`/${locale}/${name}`);
      for (const colorScheme of ["light", "dark"] as const) {
        await theme(page, colorScheme);
        const scan = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        expect(scan.violations.map((v) => `${locale} ${name} ${colorScheme} ${v.id}`)).toEqual([]);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
    }
  }
});

test("a list on its way: the signature stays still, and so do the dots with reduced motion", async ({
  page,
}) => {
  // Without scripts the waiting picture stays, exactly as a reader first sees it.
  const response = await page.request.get("/en/poetry");
  const html = await response.text();
  expect(html).toContain('data-testid="catalogue-loading"');
  await page.goto("/en/about");
  const styles = () =>
    page.evaluate(() => {
      const box = document.createElement("div");
      box.className = "system-screen brand-screen catalogue-loading";
      box.innerHTML =
        '<p class="loading-words">…</p><p class="loading-dots"><span></span><span></span><span></span></p>';
      document.querySelector("main")!.append(box);
      const logo = getComputedStyle(box, "::before");
      const dots = [...box.querySelectorAll(".loading-dots span")].map((dot) =>
        getComputedStyle(dot),
      );
      const answer = {
        logo: [logo.width, logo.height, logo.animationName, logo.transform],
        picture: logo.backgroundImage,
        dots: dots.map((dot) => dot.animationName),
        colour: dots[0]!.backgroundColor,
      };
      box.remove();
      return answer;
    });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const moving = await styles();
  expect(moving.logo).toEqual(["96px", "96px", "none", "none"]);
  expect(moving.picture).toMatch(/signature.*\.webp/);
  expect(moving.colour).toBe("rgb(255, 0, 24)");
  expect(moving.dots).toEqual(["loading-dot", "loading-dot", "loading-dot"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect((await styles()).dots).toEqual(["none", "none", "none"]);
});

test("the name and the tagline are in italic also when the site's font does not arrive", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chromium says which font a text is drawn in");
  await page.route(/\.woff2/, (route) => route.abort());
  await page.goto("/en/about", { waitUntil: "domcontentloaded" });
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("DOM.enable");
  await devtools.send("CSS.enable");
  const { root } = await devtools.send("DOM.getDocument");
  for (const selector of [".site-footer-name", ".site-footer-tagline", ".about-words"]) {
    const { nodeId } = await devtools.send("DOM.querySelector", { nodeId: root.nodeId, selector });
    const { fonts } = await devtools.send("CSS.getPlatformFontsForNode", { nodeId });
    expect(fonts.length, selector).toBeGreaterThan(0);
    for (const font of fonts) expect(font.postScriptName, selector).toMatch(/ital/i);
  }
});

test("a page asks in advance only for the logo at its top", async ({ request }) => {
  for (const path of ["/en", "/ne/poetry", "/en/account/sign-in", "/en/contact"]) {
    const html = await (await request.get(path)).text();
    const early = [...html.matchAll(/<link rel="preload" href="([^"]+)" as="image"/g)];
    expect(
      early.map(([, href]) => /\/([a-z-]+)\./.exec(href!)?.[1]),
      path,
    ).toEqual(["smiley"]);
  }
});

/** The author's pages elsewhere, in the owner's order, with the names a screen reader says. */
const ELSEWHERE = [
  ["facebook", "Facebook", "Facebook"],
  ["x", "X", "X"],
  ["whatsapp", "WhatsApp channel", "WhatsApp च्यानल"],
  ["instagram", "Instagram", "Instagram"],
] as const;

test("Facebook, X, WhatsApp and Instagram: once on every page, named, in the owner's order", async ({
  page,
}) => {
  test.slow();
  for (const locale of LOCALES) {
    for (const [path, place] of [
      ["", ".site-footer"],
      ["/contact", ".site-footer"],
      ["/account/sign-in", ".site-footer"],
      // About closes with the row itself, so its footer leaves the row out.
      ["/about", ".about"],
    ] as const) {
      await page.goto(`/${locale}${path}`);
      const links = page.getByTestId("social-links").filter({ visible: true }).getByRole("link");
      await expect(links, path).toHaveCount(4);
      await expect(page.locator(place).getByTestId("social-links")).toBeVisible();
      for (const [index, [network, en, ne]] of ELSEWHERE.entries()) {
        const link = links.nth(index);
        await expect(link).toHaveAccessibleName(
          locale === "en" ? `${en} (opens in a new tab)` : `${ne} (नयाँ ट्याबमा खुल्छ)`,
        );
        await expect(link).toHaveAttribute("href", `/go/${network}?lang=${locale}`);
        // The name is for screen readers; nothing pops up under the mouse (owner, 2026-12-28).
        expect(await link.evaluate((el) => el.outerHTML)).not.toMatch(/title/i);
        await expect(link).toHaveAttribute("target", "_blank");
        await expect(link).toHaveAttribute("rel", /\bnoopener noreferrer\b/);
      }
    }
  }
});

test("the four icons: one row inside every width, a full touch target, the theme's colours", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop-chromium", "viewport set explicitly");
  test.slow();
  /** The colour as 0 to 255: a mixed colour is written color(srgb …), not rgb(…). */
  const drawn = async (link: Locator) => {
    const value = await link.evaluate((el) => getComputedStyle(el).color);
    const parts = value.match(/[\d.]+(?:e-?\d+)?/g)!.slice(0, 3);
    return parts
      .map((n) => Math.round(Number(n) * (value.startsWith("color(") ? 255 : 1)))
      .join(" ");
  };
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    // Pages of a fixed height: the home page's lists arrive late and push its footer down.
    for (const path of ["/en/contact", "/ne/about"]) {
      await page.goto(path);
      const links = page.locator(".social-link").filter({ visible: true });
      for (const [colorScheme, ink, scarlet] of [
        // Icons take the bright scarlet itself (owner, 2026-12-28).
        ["light", "41 38 32", "255 0 24"],
        ["dark", "239 233 222", "255 0 24"],
      ] as const) {
        await page.mouse.move(0, 0);
        await theme(page, colorScheme);
        const label = `${path} ${width} ${colorScheme}`;
        const boxes = await links.evaluateAll((all) =>
          all.map((el) => {
            const box = el.getBoundingClientRect();
            return { top: box.top, left: box.left, right: box.right, h: box.height };
          }),
        );
        expect(boxes, label).toHaveLength(4);
        expect(new Set(boxes.map((box) => box.top)).size, label).toBe(1);
        for (const box of boxes) {
          expect(Math.min(box.right - box.left, box.h), label).toBeGreaterThanOrEqual(44);
          expect(box.left, label).toBeGreaterThanOrEqual(0);
          expect(box.right, label).toBeLessThanOrEqual(width);
        }
        for (const link of await links.all()) {
          await expect.poll(() => drawn(link), label).toBe(ink);
          await link.hover();
          await expect.poll(() => drawn(link), label).toBe(scarlet);
        }
      }
    }
  }
});
