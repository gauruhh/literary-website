import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { captureBaseline } from "./design-baseline";
import { quote, signInWithCode, sql } from "./support";

/**
 * Phase 7 P7-4 pages with real (CI-only, fabricated) data: the home page, the four catalogues,
 * the Collections & Series index (D9) and search's filters (D10). Runs after the publishing,
 * protected-work and search specs, whose placeholder works it reads. It creates one protected
 * placeholder poem and leaves no favourite behind.
 *
 * - No page scrolls sideways at any width from 320 to 1920 px.
 * - Home: at most four recent works, each with artwork or a typographic cover.
 * - Catalogues: one latest-work feature; poetry's opening keeps the author's line breaks.
 * - A protected work (created here and chosen as a home favourite) never shows artwork, reading
 *   time or its text on any card or in search; only its catalogue fields and the lock (C7).
 * - Collections index: grouped by form, empty groups hidden, linked from the footer and listed
 *   in the sitemap in both languages.
 * - Search filters: show narrows the results; unknown values read as "all"; axe is clean with
 *   filters applied. E3: both languages are always searched; an old `lang` parameter is ignored.
 * - Recently published: the home page's "View all" leads to it; every listed work, newest
 *   first; the form filter; a protected work shows only its catalogue fields; in the sitemap.
 * - About (branding, 2026-12-28): the signature, the name and one sentence; linked from
 *   the footer and the sitemap; axe-clean in both themes.
 */

const WIDTHS = [320, 360, 390, 768, 1024, 1280, 1920];
const PAGES = [
  "/ne",
  "/en",
  "/ne/poetry",
  "/en/stories",
  "/ne/writings",
  "/en/manga",
  "/ne/collections",
  "/en/collections",
  "/ne/latest",
  "/en/latest?show=manga",
  "/en/search",
  "/ne/search?q=placeholder&show=poetry",
  "/ne/about",
  "/en/about",
];
const run = Date.now();
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const listed = (where = "true") =>
  Number(
    sql(
      `select count(*) from public.works w where w.status = 'published' and w.deleted_at is null
       and w.published_at <= now() and (${where})`,
    ),
  );

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("no page scrolls sideways from 320 to 1920 px", async ({ page }) => {
  test.setTimeout(240_000);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of PAGES) {
      await page.goto(path);
      await test.step(`${path} at ${width}px`, () => noSidewaysScroll(page));
    }
  }
});

test("home: at most four recent works, each with artwork or a type cover", async ({ page }) => {
  expect(listed()).toBeGreaterThan(0);
  await page.goto("/en");
  const tiles = page.getByTestId("home-recent").getByTestId("work-tile");
  // The home page is cached under the catalogue tag, so compare with what it lists, not the
  // database: between one and four tiles, each with artwork or a typographic cover.
  const shown = await tiles.count();
  expect(shown).toBeGreaterThan(0);
  expect(shown).toBeLessThanOrEqual(4);
  for (const tile of await tiles.all()) {
    expect(await tile.locator("img, .work-tile-type").count()).toBeGreaterThan(0);
  }
  // The collections section links to the new index, and the old bookshelf is gone.
  await expect(page.locator('main a[href="/en/collections"]').first()).toBeVisible();
  await expect(page.locator(".bookshelf, [data-testid=collection-shelf]")).toHaveCount(0);
});

test("home on narrow phones: the forms' names stay clear of their arrows", async ({ page }) => {
  for (const locale of ["en", "ne"]) {
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/${locale}`);
      const forms = page.getByTestId("browse-forms").locator("li");
      await expect(forms).toHaveCount(4);
      const gaps = await forms.evaluateAll((items) =>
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
      expect(Math.min(...gaps), `${locale}, ${width} px: name and arrow`).toBeGreaterThanOrEqual(0);
    }
  }
});

test("catalogues: one feature; poetry's opening keeps its line breaks", async ({ page }) => {
  for (const [path, form] of [
    ["/en/poetry", "poem"],
    ["/en/stories", "story"],
    ["/en/manga", "manga"],
  ] as const) {
    await page.goto(path);
    const expected = listed(`w.kind = '${form}'`) > 0 ? 1 : 0;
    await expect(page.getByTestId("feature-work")).toHaveCount(expected);
    if (!expected) await expect(page.getByTestId("form-empty")).toBeVisible();
  }
  await page.goto("/en/poetry");
  const verse = page.getByTestId("feature-work").locator(".verse");
  if ((await verse.count()) > 0) {
    await expect(verse.first()).toHaveCSS("white-space", /pre/);
  }
  // Card dates are day-month-year in both languages (never the year first in Nepali).
  await page.goto("/ne/poetry");
  for (const meta of await page.locator("main .card-meta").allInnerTexts()) {
    expect(meta).not.toMatch(/[०-९]{4}\s+\S+\s+[०-९]{1,2}(?![०-९])/);
  }
});

test("a protected favourite shows only its catalogue fields and the lock (C7, D3 Q4)", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  // A protected published poem whose body holds a unique token, created here.
  const token = `zqlocked${run}`;
  const title = `Placeholder locked favourite ${run}`;
  const doc = JSON.stringify({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: `Placeholder body ${token}` }] },
    ],
  });
  const id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, published_doc, published_version, published_at, access_level)
                values ('poem', 'published', ${quote(`e2e-locked-favourite-${run}`)}, 'en', ${quote(title)},
                        ${quote(doc)}::jsonb, 1, now(), 'protected') returning id),
          d as (insert into public.work_drafts (work_id, title, doc) select id, ${quote(title)}, ${quote(doc)}::jsonb from w)
     select id from w`,
  );

  // Start without favourites (an earlier failed run may have left some); the panel's own
  // change below expires the cached catalogue.
  sql(`update public.works set featured_rank = null where featured_rank is not null`);
  // The administrator chooses it as a favourite (this also expires the cached catalogue).
  const admin = await browser.newContext();
  const page = await admin.newPage();
  await signInWithCode(page);
  const panel = page.getByTestId("favourites-panel");
  await panel.getByTestId("add-favourite").getByLabel("Add a favourite").selectOption(id);
  await panel.getByTestId("add-favourite").getByRole("button", { name: "Add" }).click();
  await expect(panel.getByTestId("favourite").filter({ hasText: title })).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  try {
    for (const path of ["/en", "/en/poetry"]) {
      await visitor.goto(path);
      const card = visitor
        .locator("[data-testid=feature-work], [data-testid=index-row], [data-testid=work-tile]")
        .filter({ hasText: title })
        .first();
      await expect(card.getByTestId("protected-badge")).toBeVisible();
      await expect(card.locator("img")).toHaveCount(0);
      await expect(card).not.toContainText(/min read/);
      expect(await visitor.content()).not.toContain(token);
    }
    // On the home page it is listed among the favourites, by title.
    await visitor.goto("/en");
    await expect(
      visitor.getByTestId("favourites").getByRole("heading", { level: 3, name: title }),
    ).toBeVisible();
    // Search never finds it by its text, with or without a filter.
    for (const query of [`q=${token}`, `q=${token}&show=poetry`, `q=${token}&lang=en`]) {
      await visitor.goto(`/en/search?${query}`);
      await expect(visitor.getByTestId("search-none")).toBeVisible();
      expect(await visitor.content()).not.toContain(`Placeholder body ${token}`);
    }
  } finally {
    // Leave no favourite behind (through the panel, so the home page is expired too).
    await page.goto("/admin");
    await panel.getByRole("button", { name: `Remove “${title}” from the favourites` }).click();
    await expect(panel).toContainText("No favourites chosen.");
    await admin.close();
  }
});

test("collections index: grouped by form, empty groups and collections hidden, linked, in the sitemap", async ({
  page,
  request,
}) => {
  const published = Number(
    sql(
      `select count(*) from public.collections c where c.status = 'published' and c.published_at <= now()
       and exists (select 1 from public.collection_items i join public.works w on w.id = i.work_id
                   where i.collection_id = c.id and w.status = 'published' and w.deleted_at is null
                   and w.published_at <= now())`,
    ),
  );
  await page.goto("/en/collections");
  await expect(page.getByRole("heading", { level: 1, name: "Collections & Series" })).toBeVisible();
  const index = page.getByTestId("collections-index");
  if (published === 0) {
    await expect(index.getByTestId("collections-empty")).toBeVisible();
  } else {
    for (const group of await index.locator("section[data-testid^=collections-]").all()) {
      await expect(group.getByTestId("collection-card").first()).toBeVisible();
    }
    const first = index.getByTestId("collection-card").first().getByRole("link").first();
    const href = await first.getAttribute("href");
    expect(href).toMatch(/^\/en\/collections\/[^/]+$/);
    await first.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  }
  // The footer links to it, in each language.
  await page.goto("/ne");
  await expect(page.locator('footer a[href="/ne/collections"]')).toBeVisible();
  const sitemap = await (await request.get("/sitemap.xml")).text();
  // Each page is listed once, at its Nepali address, with both languages as alternates.
  expect(sitemap).toContain("/ne/collections</loc>");
  expect(sitemap).toMatch(/hreflang="en" href="[^"]*\/en\/collections"/);
});

test("search filters narrow the results; unknown values read as all; axe is clean", async ({
  page,
}) => {
  // Show: poetry only.
  await page.goto("/en/search?q=placeholder&show=poetry");
  await expect(
    page.getByTestId("search-show").getByRole("link", { name: "Poetry" }),
  ).toHaveAttribute("aria-current", "true");
  const works = page.getByTestId("search-works").locator("li .card-kicker");
  // textContent: the kicker is upper-cased by CSS only.
  for (const kicker of await works.allTextContents()) expect(kicker).toMatch(/^Poetry/);
  // A form filter narrows collections too: any collection shown is a poetry collection.
  for (const kicker of await page
    .getByTestId("search-collections")
    .locator("li .card-kicker")
    .allTextContents()) {
    expect(kicker).toMatch(/^Poetry · /);
  }
  await expect(page.getByTestId("search-filter-summary")).toBeVisible();

  const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  expect(axe.violations).toEqual([]);

  // Show: collections only.
  await page.goto("/en/search?q=placeholder&show=collections");
  await expect(page.getByTestId("search-works")).toHaveCount(0);

  // Language (E3, SEARCH-03): no language row; both languages are always searched, and an old
  // link with `lang` opens with the parameter ignored (the same results as without it).
  const titlesOf = () => page.getByTestId("search-works").locator("li h3").allTextContents();
  await page.goto("/en/search?q=placeholder");
  const both = await titlesOf();
  const old = await page.goto("/en/search?q=placeholder&lang=ne");
  expect(old?.status()).toBe(200);
  await expect(page.getByTestId("search-lang")).toHaveCount(0);
  expect(await titlesOf()).toEqual(both);

  // Unknown values are read as "all" (never an error page).
  const unknown = await page.goto("/en/search?q=placeholder&show=bogus&lang=xx");
  expect(unknown?.status()).toBe(200);
  await expect(page.getByTestId("search-show").getByRole("link", { name: "All" })).toHaveAttribute(
    "aria-current",
    "true",
  );

  // No query: the start state, with recent works of the chosen form.
  await page.goto("/en/search?show=poetry");
  await expect(page.getByTestId("search-start")).toBeVisible();
  await expect(page.getByTestId("search-count")).toHaveCount(0);

  // E3 (SEARCH-05): the start state shows the six newest eligible works; "See all" appears only
  // when there are more, and leads to Recently published (All) or the form's catalogue.
  // Counted against Recently published, which lists every published work of each form.
  for (const show of ["all", "poetry", "stories", "writings", "manga"] as const) {
    await page.goto(show === "all" ? "/en/latest" : `/en/latest?show=${show}`);
    await expect(page.getByTestId("latest")).toBeVisible();
    const eligible = await page.getByTestId("latest-works").getByTestId("work-tile").count();
    await page.goto(show === "all" ? "/en/search" : `/en/search?show=${show}`);
    await expect(page.getByTestId("search-start")).toBeVisible();
    await expect(page.getByTestId("search-recent").locator(":scope > li")).toHaveCount(
      Math.min(eligible, 6),
    );
    const seeAll = page.getByTestId("search-see-all");
    await expect(seeAll, `${show}: ${eligible} eligible`).toHaveCount(eligible > 6 ? 1 : 0);
    if (eligible > 6) {
      await expect(seeAll).toHaveAttribute("href", show === "all" ? "/en/latest" : `/en/${show}`);
    }
  }
  // Collections: unchanged, every collection and no "See all".
  await page.goto("/en/search?show=collections");
  await expect(page.getByTestId("search-see-all")).toHaveCount(0);
});

test("recently published: from the home page, newest first, filtered, protected works locked", async ({
  page,
  request,
}) => {
  // The home page's "View all" leads here, not to search.
  await page.goto("/en");
  const viewAll = page.getByTestId("home-recent").getByRole("link", { name: "View all" });
  await expect(viewAll).toHaveAttribute("href", "/en/latest");
  await viewAll.click();
  await expect(page).toHaveURL(/\/en\/latest$/);
  await expect(page.getByRole("heading", { level: 1, name: "Recently published" })).toBeVisible();
  await expect(
    page.getByTestId("latest-filter").getByRole("link", { name: "All" }),
  ).toHaveAttribute("aria-current", "true");

  // Every listed work (more than the home page's four), newest first.
  const tiles = page.getByTestId("latest-works").getByTestId("work-tile");
  const slugs = async () =>
    (
      await tiles
        .locator("a.card-link")
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")))
    ).map((href) => href!.split("/works/")[1]!);
  // After a client navigation the list streams in (a Suspense boundary): wait for it to arrive
  // before reading it.
  await expect(tiles.first()).toBeVisible();
  const all = await slugs();
  expect(all.length).toBeGreaterThan(4);
  expect(new Set(all).size).toBe(all.length);
  const dates = sql(
    `select string_agg(to_char(published_at, 'YYYY-MM-DD"T"HH24:MI:SS.US'), ',' order by array_position(array[${all
      .map((slug) => quote(slug))
      .join(
        ",",
      )}]::text[], slug)) from public.works where slug in (${all.map((slug) => quote(slug)).join(",")})`,
  ).split(",");
  expect(dates).toHaveLength(all.length);
  expect([...dates].sort().reverse()).toEqual(dates);
  for (const tile of await tiles.all()) {
    expect(await tile.locator("img, .work-tile-type").count()).toBeGreaterThan(0);
  }

  // A protected work: its catalogue fields and the lock only (C7).
  const locked = tiles.filter({ has: page.getByTestId("protected-badge") });
  expect(await locked.count()).toBeGreaterThan(0);
  for (const tile of await locked.all()) {
    await expect(tile.locator("img")).toHaveCount(0);
    await expect(tile).not.toContainText(/min read/);
  }
  expect(await page.content()).not.toContain("Placeholder body zqlocked");

  // The form filter keeps the order and shows one form only; axe is clean, in both languages.
  await page.getByTestId("latest-filter").getByRole("link", { name: "Poetry" }).click();
  await expect(page).toHaveURL(/\/en\/latest\?show=poetry$/);
  // Wait until the streamed, filtered list has replaced the previous one.
  await expect
    .poll(async () => {
      const kickers = await tiles.locator(".card-kicker").allTextContents();
      return kickers.length > 0 && kickers.every((kicker) => /^Poetry/.test(kicker));
    })
    .toBe(true);
  const poems = await slugs();
  expect(poems.length).toBeGreaterThan(0);
  expect(all.filter((slug) => poems.includes(slug))).toEqual(poems);
  for (const kicker of await tiles.locator(".card-kicker").allTextContents()) {
    expect(kicker).toMatch(/^Poetry/);
  }
  expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);
  await page.goto("/ne/latest");
  await expect(page.getByRole("heading", { level: 1, name: "भर्खरै प्रकाशित" })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);

  // Unknown values read as "all"; a filtered view points to the page itself; in the sitemap.
  const unknown = await page.goto("/en/latest?show=collections");
  expect(unknown?.status()).toBe(200);
  expect(await slugs()).toEqual(all);
  await page.goto("/en/latest?show=manga");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/latest$/);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/ne/latest</loc>");
  expect(sitemap).toMatch(/hreflang="en" href="[^"]*\/en\/latest"/);
});

test("about: the signature, the name and one sentence; linked from the footer, in the sitemap", async ({
  page,
  request,
  browser,
}) => {
  for (const [locale, words] of [
    ["en", "A boy, kinder and dumber than yesterday."],
    ["ne", "एउटा केटो, हिजोभन्दा दयालु र हिजोभन्दा मूर्ख।"],
  ] as const) {
    const response = await page.goto(`/${locale}/about`);
    expect(response?.status()).toBe(200);
    const about = page.getByTestId("about");
    await expect(about.getByRole("heading", { level: 1, name: "Gaurab Subedi" })).toBeVisible();
    // Nothing else is said about the author; below stand the four icons (owner, 2026-12-28).
    const lines = (await about.innerText()).trim().split(/\n+/);
    expect(lines.slice(0, 2)).toEqual(["Gaurab Subedi", words]);
    expect(lines).toHaveLength(6);
    await expect(about.getByRole("link")).toHaveCount(4);
    // The preview stays out of search engines, like every page.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator(`footer a[href="/${locale}/about"]`)).toHaveCount(1);
    await expect(page.getByTestId("theme-toggle")).toHaveAttribute("data-ready", "");
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await expect(page.locator("html")).toHaveAttribute("data-theme", scheme);
      const scan = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(scan.violations.map((v) => `${locale} ${scheme} ${v.id}`)).toEqual([]);
    }
    await page.emulateMedia({ colorScheme: null });
  }
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/ne/about</loc>");
  // Their text does not exist yet (D8).
  expect(sitemap).not.toMatch(/\/(privacy|terms)</);
  await captureBaseline(browser, "about", "/ne/about");
});
