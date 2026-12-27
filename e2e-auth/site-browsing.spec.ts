import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { captureBaseline } from "./design-baseline";
import { quote, signInWithCode, sql } from "./support";

/**
 * Phase 7 P7-5 Batch B, the browsing pages (owner, 2026-12-17), with fabricated, labelled
 * placeholder works only. Runs after media.spec (whose shared placeholder image is set as a
 * collection's cover) and site-pages.spec.
 *
 * - Poetry list: one or two lines of the excerpt or the first stanza, exactly as written
 *   (indentation, blank lines before the poem, a one-line stanza, a long line, mixed Nepali
 *   and English); nothing added.
 * - Protected text never appears in the HTML, metadata, structured data, page data or any
 *   response, on the poetry list, a collection page, search or a client-side navigation.
 * - Collection pages: a typographic cover (an author's cover set in the database is not
 *   shown yet, and never as a broken image), the description only when written, the number of works, Start reading to the first work every visitor can open,
 *   the author's order, protected entries by their catalogue fields; empty parts hidden.
 * - Cards: no card shows its title twice; links are named by the title.
 * - Search on phones: each filter group is one row that scrolls sideways (only the row, never
 *   the page), with a fade; the selected filter is in view on first load, after a refresh,
 *   from a direct link and after back and forward; keyboard reachable; axe clean at 320 px.
 */

test.describe.configure({ mode: "serial" });

const run = Date.now();
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
// Never on a page: the protected poems' text (a unique token in each body).
const SECRET = `zqbatchbsecret${run}`;
const SECRET_TWO = `zqbatchbother${run}`;

type Poem = { key: string; slug: string; title: string; lang: "en" | "ne"; id: string };
const poem = (key: string, lang: "en" | "ne" = "en"): Poem => ({
  key,
  slug: `e2e-browse-${key}-${run}`,
  title: lang === "ne" ? `नमुना कविता ${key} ${run}` : `Placeholder browse poem ${key} ${run}`,
  lang,
  id: "",
});
const poems = {
  newest: poem("newest"),
  indent: poem("indent"),
  blankStart: poem("blank-start"),
  oneLine: poem("one-line"),
  long: poem("long"),
  mixed: poem("mixed", "ne"),
  excerpt: poem("excerpt"),
  locked: poem("locked"),
  lockedDescribed: poem("locked-described"),
  draft: poem("draft"),
};
const LONG = `Placeholder long line ${"that keeps going without a break ".repeat(6).trim()}`;

const verse = (...stanzas: string[]) =>
  JSON.stringify({
    type: "doc",
    content: stanzas.map((text) =>
      text ? { type: "verse", content: [{ type: "text", text }] } : { type: "verse" },
    ),
  });

type Collection = { slug: string; title: string; id: string };
const collection = (key: string): Collection => ({
  slug: `e2e-browse-${key}-${run}`,
  title: `Placeholder browse ${key} ${run}`,
  id: "",
});
const covered = collection("covered-series");
const plain = collection("plain-collection");
const empty = collection("empty-collection");
const lockedOnly = collection("locked-collection");

function insertPoem(
  work: Poem,
  doc: string,
  publishedAt: string,
  options: { excerpt?: string; access?: "public" | "protected"; draft?: boolean } = {},
) {
  const published = !options.draft;
  work.id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, excerpt, published_doc, published_version, published_at, access_level)
                values ('poem', ${published ? "'published'" : "'draft'"}, ${quote(work.slug)}, ${quote(work.lang)}, ${quote(work.title)},
                        ${options.excerpt ? quote(options.excerpt) : "null"},
                        ${published ? `${quote(doc)}::jsonb` : "null"}, ${published ? "1" : "null"},
                        ${published ? `${quote(publishedAt)}::timestamptz` : "null"}, ${quote(options.access ?? "public")})
                returning id),
          d as (insert into public.work_drafts (work_id, title, doc) select id, ${quote(work.title)}, ${quote(doc)}::jsonb from w)
     select id from w`,
  );
}

function insertCollection(
  target: Collection,
  kind: "series" | "collection",
  works: Poem[],
  options: { description?: string; cover?: string; lang?: "en" | "ne" } = {},
) {
  target.id = sql(
    `with c as (insert into public.collections (kind, status, slug, lang, title, description, cover_media_id, published_at)
     values (${quote(kind)}, 'published', ${quote(target.slug)}, ${quote(options.lang ?? "en")}, ${quote(target.title)},
             ${options.description ? quote(options.description) : "null"},
             ${options.cover ? `${quote(options.cover)}::uuid` : "null"}, now())
     returning id) select id from c`,
  );
  works.forEach((work, index) =>
    sql(
      `insert into public.collection_items (collection_id, work_id, position)
       values (${quote(target.id)}, ${quote(work.id)}, ${index + 1})`,
    ),
  );
}

/** A visitor's page (no session) that records every same-origin response body. */
async function recordedVisitor(browser: Browser) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  const bodies: Promise<string>[] = [];
  // Same-origin responses only (the site's own documents, page data and scripts).
  const origin = String(test.info().project.use.baseURL);
  page.on("response", (response) => {
    if (!response.url().startsWith(origin)) return;
    bodies.push(response.text().catch(() => ""));
  });
  return { page, bodies, close: () => context.close() };
}

async function expectNoProtectedText(page: Page, bodies: Promise<string>[], where = page.url()) {
  const html = await page.content();
  for (const secret of [SECRET, SECRET_TWO]) {
    expect(html, where).not.toContain(secret);
    for (const body of await Promise.all(bodies)) expect(body, where).not.toContain(secret);
  }
}

const previewLines = (row: Locator) =>
  row.getByTestId("poem-preview").locator(".verse-line").allTextContents();
const rowOf = (page: Page, work: Poem) =>
  page.getByTestId("index-row").filter({ hasText: work.title });

test("set up: placeholder poems with openings, protected poems and collections", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const base = Date.now() - 5_000;
  const at = (ms: number) => new Date(base - ms).toISOString();
  // The newest is the poetry page's feature; the others are rows of the list below it.
  insertPoem(poems.newest, verse("Placeholder newest poem line (fabricated)"), at(0));
  insertPoem(
    poems.indent,
    verse(
      "    Placeholder indented line (fabricated)\nPlaceholder second line\nPlaceholder third line",
    ),
    at(1),
  );
  insertPoem(
    poems.blankStart,
    verse("", "Placeholder after a blank start\nPlaceholder line two"),
    at(2),
  );
  insertPoem(
    poems.oneLine,
    verse("Placeholder one-line stanza", "Placeholder next stanza line"),
    at(3),
  );
  insertPoem(poems.long, verse(`${LONG}\nPlaceholder short second line`), at(4));
  insertPoem(poems.mixed, verse("नमुना पङ्क्ति (placeholder line)\n  placeholder पङ्क्ति दुई"), at(5));
  insertPoem(poems.excerpt, verse("Placeholder body line that is not the excerpt"), at(6), {
    excerpt: "Placeholder excerpt one\n  Placeholder excerpt two\nPlaceholder excerpt three",
  });
  insertPoem(poems.locked, verse(`Placeholder protected body ${SECRET}`), at(7), {
    access: "protected",
  });
  insertPoem(poems.lockedDescribed, verse(`Placeholder protected body ${SECRET_TWO}`), at(8), {
    access: "protected",
    excerpt: "Placeholder public description (fabricated)",
  });
  insertPoem(poems.draft, verse("Placeholder draft line"), at(9), { draft: true });

  // media.spec's shared placeholder image (no work) is the series' cover.
  const shared = sql(
    `select id from public.media where role = 'original' and kind = 'image' and work_id is null
     and exists (select 1 from public.media v where v.original_id = media.id and v.role = 'variant')
     order by created_at limit 1`,
  );
  expect(shared, "a shared placeholder image from media.spec").toMatch(/^[0-9a-f-]{36}$/);
  insertCollection(covered, "series", [poems.locked, poems.draft, poems.indent, poems.oneLine], {
    description: "Placeholder series description (fabricated).",
    cover: shared,
    lang: "en",
  });
  insertCollection(plain, "collection", [poems.mixed, poems.long], { lang: "ne" });
  // A card with a cover: the same shared placeholder image as one poem's cover.
  sql(
    `update public.works set cover_media_id = ${quote(shared)}::uuid where id = ${quote(poems.indent.id)}`,
  );
  insertCollection(empty, "collection", [poems.draft]);
  insertCollection(lockedOnly, "collection", [poems.locked]);

  // Saving the series' details through the dashboard expires the cached catalogue.
  await signInWithCode(page);
  await page.goto(`/admin/collections/${covered.id}`);
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Details saved." })).toBeVisible();
});

test("poetry list: one or two lines of the excerpt or first stanza, exactly as written", async ({
  browser,
}) => {
  const { page, bodies, close } = await recordedVisitor(browser);
  try {
    await page.goto("/en/poetry");
    await expect(rowOf(page, poems.indent)).toHaveCount(1);
    expect(await previewLines(rowOf(page, poems.indent))).toEqual([
      "    Placeholder indented line (fabricated)",
      "Placeholder second line",
    ]);
    // The indentation is kept on screen too (pre-wrap), not only in the markup.
    await expect(rowOf(page, poems.indent).getByTestId("poem-preview")).toHaveCSS(
      "white-space",
      /pre/,
    );
    expect(await previewLines(rowOf(page, poems.blankStart))).toEqual([
      "Placeholder after a blank start",
      "Placeholder line two",
    ]);
    expect(await previewLines(rowOf(page, poems.oneLine))).toEqual(["Placeholder one-line stanza"]);
    expect(await previewLines(rowOf(page, poems.long))).toEqual([
      LONG,
      "Placeholder short second line",
    ]);
    const mixed = rowOf(page, poems.mixed);
    expect(await previewLines(mixed)).toEqual([
      "नमुना पङ्क्ति (placeholder line)",
      "  placeholder पङ्क्ति दुई",
    ]);
    await expect(mixed.getByTestId("poem-preview")).toHaveAttribute("lang", "ne");
    expect(await previewLines(rowOf(page, poems.excerpt))).toEqual([
      "Placeholder excerpt one",
      "  Placeholder excerpt two",
    ]);
    // Nothing added to show the poem goes on.
    for (const text of await page.getByTestId("poem-preview").allTextContents()) {
      expect(text).not.toMatch(/…|\.\.\./);
    }
    // Protected: no text of the work; the owner's public description only, where written.
    await expect(rowOf(page, poems.locked).getByTestId("poem-preview")).toHaveCount(0);
    await expect(rowOf(page, poems.locked).getByTestId("protected-badge")).toBeVisible();
    expect(await previewLines(rowOf(page, poems.lockedDescribed))).toEqual([
      "Placeholder public description (fabricated)",
    ]);
    await expect(rowOf(page, poems.draft)).toHaveCount(0);

    // No sideways scroll on a narrow phone, even with the long line.
    await page.setViewportSize({ width: 320, height: 800 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(axe.violations).toEqual([]);

    // A client-side navigation (page data fetched by the router) and the Nepali page.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/en");
    await page.locator('header a[href="/en/poetry"]').first().click();
    await expect(page).toHaveURL(/\/en\/poetry$/);
    await expect(rowOf(page, poems.indent)).toHaveCount(1);
    await page.goto("/ne/poetry");
    await expectNoProtectedText(page, bodies);
  } finally {
    await close();
  }
  await captureBaseline(browser, "browse-poetry-previews", "/ne/poetry");
});

test("protected text is in no page, metadata, structured data or response", async ({
  browser,
  request,
}) => {
  const { page, bodies, close } = await recordedVisitor(browser);
  try {
    for (const path of [
      "/en/poetry",
      `/en/collections/${covered.slug}`,
      `/ne/collections/${lockedOnly.slug}`,
      `/en/search?q=${encodeURIComponent(poems.locked.title)}`,
      // The protected text's other words (the token itself would be echoed as the query).
      `/en/search?q=${encodeURIComponent("Placeholder protected body")}`,
      "/en/latest",
      "/en",
    ]) {
      await page.goto(path);
      await expectNoProtectedText(page, bodies);
    }
  } finally {
    await close();
  }
  for (const path of ["/sitemap.xml", "/en/poetry", `/en/collections/${covered.slug}`]) {
    // The page data a router fetch would receive, as well as the documents.
    for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
      const body = await (await request.get(path, { headers })).text();
      expect(body).not.toContain(SECRET);
      expect(body).not.toContain(SECRET_TWO);
    }
  }
});

test("collection page: type cover, description, count, Start reading, the author's order", async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  try {
    await page.goto(`/en/collections/${covered.slug}`);
    const head = page.locator(".collection-landing");
    // The author's cover is set in the database, but visitors cannot look up its served copies
    // without a new database function (owner's decision pending): the typographic cover shows,
    // never a broken image.
    await expect(page.getByTestId("collection-cover").locator("img")).toHaveCount(0);
    await expect(page.getByTestId("collection-cover").locator(".type-cover")).toHaveCount(1);
    await expect(head.getByRole("heading", { level: 1 })).toHaveText(covered.title);
    await expect(page.getByTestId("collection-description")).toHaveText(
      "Placeholder series description (fabricated).",
    );
    // Three published entries (the draft is never listed or linked).
    await expect(head.locator(".card-meta")).toHaveText("3 works");
    const rows = page.getByTestId("collection-works").getByTestId("index-row");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText(poems.locked.title);
    await expect(rows.nth(0).getByTestId("protected-badge")).toBeVisible();
    await expect(rows.nth(0)).not.toContainText(/min read/);
    await expect(rows.nth(1)).toContainText(poems.indent.title);
    await expect(rows.nth(2)).toContainText(poems.oneLine.title);
    expect(await page.content()).not.toContain(poems.draft.slug);
    // Start reading skips the protected first entry: the first work everyone can open.
    const start = page.getByTestId("start-reading");
    await expect(start).toHaveText("Start reading");
    await expect(start).toHaveAttribute("href", `/en/works/${poems.indent.slug}`);
    await start.click();
    await expect(page).toHaveURL(new RegExp(`/en/works/${poems.indent.slug}$`));
    const axeTarget = `/en/collections/${covered.slug}`;
    await page.goto(axeTarget);
    expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);

    // No cover, no description: a typographic cover, and no empty description.
    await page.goto(`/ne/collections/${plain.slug}`);
    await expect(page.getByTestId("collection-cover").locator("img")).toHaveCount(0);
    await expect(page.getByTestId("collection-cover").locator(".type-cover")).toHaveCount(1);
    await expect(page.getByTestId("collection-description")).toHaveCount(0);
    await expect(page.getByTestId("start-reading")).toHaveText("पढ्न सुरु गर्नुहोस्");
    await expect(page.getByTestId("start-reading")).toHaveAttribute(
      "href",
      `/ne/works/${poems.mixed.slug}`,
    );
    await expect(page.locator(".collection-landing .card-meta")).toHaveText("२ रचना");

    // Empty (its only work is a draft): the empty note, no count and no Start reading.
    await page.goto(`/en/collections/${empty.slug}`);
    await expect(page.getByTestId("collection-empty")).toBeVisible();
    await expect(page.getByTestId("start-reading")).toHaveCount(0);
    await expect(page.locator(".collection-landing .card-meta")).toHaveCount(0);

    // Only a protected work: listed with its lock; nothing every visitor can open first.
    await page.goto(`/en/collections/${lockedOnly.slug}`);
    await expect(page.getByTestId("index-row").getByTestId("protected-badge")).toBeVisible();
    await expect(page.getByTestId("start-reading")).toHaveCount(0);

    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const target of [covered, plain]) {
        await page.goto(`/en/collections/${target.slug}`);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
          `${target.slug} at ${width}`,
        ).toBeLessThanOrEqual(0);
      }
    }
  } finally {
    await context.close();
  }
  await captureBaseline(browser, "browse-collection-cover", `/ne/collections/${covered.slug}`);
  await captureBaseline(browser, "browse-collection-plain", `/ne/collections/${plain.slug}`);
  await captureBaseline(browser, "browse-collection-empty", `/ne/collections/${empty.slug}`);
});

test("cards: no title shown twice, with or without a cover; links named by the title", async ({
  page,
}) => {
  for (const path of ["/en", "/en/latest", "/en/stories", "/en/manga", "/ne/latest"]) {
    await page.goto(path);
    const cards = page.locator(
      "[data-testid=work-tile], [data-testid=cover-card], [data-testid=manga-card], [data-testid=book-card]",
    );
    for (const card of await cards.all()) {
      const title = (await card.locator(".card-title").innerText()).trim();
      const text = await card.innerText();
      expect(text.split(title).length - 1, `${path}: “${title}”`).toBe(1);
      await expect(card.locator(".card-title").getByRole("link")).toHaveAccessibleName(title);
    }
  }
  // Both kinds: a poem with a cover (set up above) and one without, each titled once.
  await page.goto("/en/latest");
  const withCover = page.getByTestId("work-tile").filter({ hasText: poems.indent.title });
  const without = page.getByTestId("work-tile").filter({ hasText: poems.oneLine.title });
  await expect(withCover.locator("img")).toHaveAttribute("src", /^\/media\/[0-9a-f-]{36}$/);
  await expect(withCover.locator("img")).toHaveAttribute("alt", "");
  await expect(without.locator("img")).toHaveCount(0);
  await expect(without.locator(".work-tile-icon")).toHaveCount(1);
  for (const tile of [withCover, without]) {
    const title = (await tile.locator(".card-title").innerText()).trim();
    expect((await tile.innerText()).split(title).length - 1).toBe(1);
  }
});

/** The selected filter of a row is fully in view, inside its row and on screen. */
async function selectedInView(page: Page, row: string, name: string) {
  const link = page.getByTestId(row).getByRole("link", { name, exact: true });
  await expect(link).toHaveAttribute("aria-current", "true");
  await expect(link).toBeInViewport({ ratio: 1 });
  const inside = await link.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const frame = element.closest("[data-filter-row]")!.getBoundingClientRect();
    return box.left >= frame.left - 0.5 && box.right <= frame.right + 0.5;
  });
  expect(inside, `${name} inside its row`).toBe(true);
}

async function noPageScroll(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

test("search on phones: a sideways filter row; the selected filter stays in view", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 320, height: 720 },
  });
  const page = await context.newPage();
  try {
    // A direct link to the last filter. E3: the language row is gone and both languages are
    // always searched; an old link with `lang` still opens (the parameter is ignored).
    await page.goto("/en/search?show=collections&lang=en");
    await noPageScroll(page);
    await expect(page.getByTestId("search-lang")).toHaveCount(0);
    for (const id of ["search-show"]) {
      const row = page.getByTestId(id);
      await expect(row).toHaveCSS("flex-wrap", "nowrap");
      await expect(row).toHaveCSS("overflow-x", "auto");
      // The hint: the row fades at its edge where more filters wait.
      expect(await row.evaluate((element) => getComputedStyle(element).maskImage)).toMatch(
        /gradient/,
      );
      // One row: every filter on the same line.
      const tops = await row
        .locator("a")
        .evaluateAll((links) => links.map((link) => Math.round(link.getBoundingClientRect().top)));
      expect(new Set(tops).size).toBe(1);
    }
    // The show row does not fit at 320 px: it scrolls, and the page does not.
    expect(
      await page
        .getByTestId("search-show")
        .evaluate((element) => element.scrollWidth > element.clientWidth),
    ).toBe(true);
    await selectedInView(page, "search-show", "Collections");
    // The hint is a static fade (no animation: nothing moves, and pages settle for the
    // accessibility checks), and the last filter is fully clear of it at the row's end.
    const end = await page.getByTestId("search-show").evaluate((row) => {
      row.scrollLeft = row.scrollWidth;
      const last = row.lastElementChild!.getBoundingClientRect();
      return {
        animations: row.getAnimations().length,
        clear: row.getBoundingClientRect().right - last.right,
      };
    });
    expect(end.animations).toBe(0);
    expect(end.clear).toBeGreaterThanOrEqual(31.5);
    await page.reload();
    expect((await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations).toEqual([]);

    // After a refresh.
    await page.reload();
    await selectedInView(page, "search-show", "Collections");

    // Loaded wide, then narrowed (a phone turned, a window resized): still in view.
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload();
    await page.setViewportSize({ width: 320, height: 720 });
    await selectedInView(page, "search-show", "Collections");

    // Back and forward between two filters.
    await page.getByTestId("search-show").getByRole("link", { name: "All", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/search$/);
    await selectedInView(page, "search-show", "All");
    await page.goBack();
    await expect(page).toHaveURL(/show=collections/);
    await selectedInView(page, "search-show", "Collections");
    await page.goForward();
    await expect(page).toHaveURL(/\/en\/search$/);
    await selectedInView(page, "search-show", "All");
    await noPageScroll(page);

    // Keyboard: Tab reaches every filter in order, and each one is scrolled into view.
    await page.goto("/ne/search");
    const show = page.getByTestId("search-show").getByRole("link");
    await show.first().focus();
    const count = await show.count();
    for (let index = 0; index < count; index += 1) {
      await expect(show.nth(index)).toBeFocused();
      await expect(show.nth(index)).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Tab");
    }
    await noPageScroll(page);
    // Screen readers: the row is a named list of links, the selected one marked current.
    await expect(page.getByRole("list", { name: "देखाउनुहोस्" })).toBeVisible();
  } finally {
    await context.close();
  }
  await captureBaseline(browser, "browse-search-selected", "/ne/search?show=collections");
});

/**
 * Phase 7 P7-5 E2 (HDR-01, owner 2026-12-18): the returning header on real listing pages (the
 * placeholder works above), and never on a work page. The full behaviour (focus, menu, anchors,
 * history, reduced motion, no script) is in e2e/returning-header.spec.ts; here: the real pages.
 */
test("returning header: real listing pages hide and return it; a work page keeps the static one", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const scrollBy = (page: Page, dy: number) =>
    page.evaluate(async (dy) => {
      for (let done = 0; done < Math.abs(dy); done += 40) {
        window.scrollBy(0, Math.sign(dy) * 40);
        await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      }
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    }, dy);
  const header = (page: Page) => page.locator(".site-header");
  const behaviourDownloaded = async (page: Page) => {
    const urls = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
        .filter((name) => /\.m?js($|\?)/.test(new URL(name).pathname)),
    );
    const bodies = await Promise.all(
      urls.map((url) => page.request.get(url).then((response) => response.text())),
    );
    return bodies.some((body) => body.includes("--returning-header"));
  };
  for (const viewport of [
    { width: 390, height: 664 },
    { width: 1440, height: 700 },
  ]) {
    const context = await browser.newContext({
      viewport,
      storageState: { cookies: [], origins: [] },
    });
    const page = await context.newPage();
    try {
      for (const path of [
        "/en",
        "/en/poetry",
        "/ne/latest",
        "/en/collections",
        `/en/collections/${covered.slug}`,
        "/en/search?q=Placeholder",
      ]) {
        await page.goto(path);
        await expect(header(page), path).toHaveAttribute("data-returning", "shown");
        expect(await behaviourDownloaded(page), path).toBe(true);
        const room = await page.evaluate(
          () => document.documentElement.scrollHeight - window.innerHeight,
        );
        if (room < 400) continue; // A short page: nothing to hide it for.
        await scrollBy(page, 360);
        await expect(header(page), path).toHaveAttribute("data-returning", "hidden");
        const hidden = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        expect(hidden.violations, `${path} hidden`).toEqual([]);
        await scrollBy(page, -40);
        await expect(header(page), path).toHaveAttribute("data-returning", "shown");
        const shown = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        expect(shown.violations, `${path} shown`).toEqual([]);
      }
      // Back to top from the end of a real catalogue: the very top, the header shown.
      await page.goto("/en/poetry");
      await expect(header(page)).toHaveAttribute("data-returning", "shown");
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await scrollBy(page, 80);
      await page.getByTestId("back-to-top").click();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await expect(header(page)).toHaveAttribute("data-returning", "shown");
      // A work page (excluded): the accepted static header, and the behaviour never downloaded,
      // also after the listing pages' own script was prefetched through the header's links.
      await page.goto(`/en/works/${poems.newest.slug}`, { waitUntil: "load" });
      await page.waitForTimeout(1500);
      await expect(header(page)).not.toHaveAttribute("data-returning", /.*/);
      expect(await header(page).evaluate((el) => getComputedStyle(el).position)).toBe("relative");
      expect(await behaviourDownloaded(page)).toBe(false);
      // From a listing page to a work page client-side (a card link): nothing keeps running.
      await page.goto("/en/poetry");
      await expect(header(page)).toHaveAttribute("data-returning", "shown");
      await page.locator(`a[href="/en/works/${poems.newest.slug}"]`).first().click();
      await expect(page).toHaveURL(new RegExp(`/en/works/${poems.newest.slug}$`));
      await expect(header(page)).not.toHaveAttribute("data-returning", /.*/);
      await scrollBy(page, 360);
      await scrollBy(page, -40);
      await expect(header(page)).not.toHaveAttribute("data-returning", /.*/);
      expect(await header(page).evaluate((el) => getComputedStyle(el).position)).toBe("relative");
      expect(
        await page.evaluate(() =>
          document.documentElement.style.getPropertyValue("--returning-header"),
        ),
      ).toBe("");
    } finally {
      await context.close();
    }
  }
});

/**
 * K1 (owner's option B, 2026-12-18): on a real work page, a theme change while the pointer
 * rests on Like and keyboard focus is on the theme switch. No colour or background
 * transition runs at any frame for 200 ms, and the reactions, buttons and the page have their
 * final colours from the change on (E1 had faded them over 150 ms).
 */
test("K1: a theme change over the reactions toolbar is instant", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  try {
    await page.goto(`/en/works/${poems.newest.slug}`);
    await expect(page.locator('[data-testid="reactions"][data-ready]')).toBeVisible();
    const reaction = page.getByTestId("like");
    await reaction.scrollIntoViewIfNeeded();
    await expect(page.getByTestId("theme-toggle")).toHaveAttribute("data-ready", "");
    for (const to of ["dark", "light"]) {
      await reaction.hover();
      // Focus on the theme switch without scrolling, so the pointer stays on the reaction.
      await page.evaluate(() =>
        document
          .querySelector<HTMLElement>('[data-testid="theme-toggle"]')!
          .focus({ preventScroll: true }),
      );
      expect(await reaction.evaluate((element) => element.matches(":hover"))).toBe(true);
      // The hover colour has arrived (150 ms): what is measured is the theme change alone.
      await page.evaluate(() =>
        Promise.all(document.getAnimations().map((one) => one.finished.catch(() => undefined))),
      );
      // Watching first, then the key: started together, the theme could change unseen and the test
      // waited for ever (CI run 52124183004).
      const watching = await page.evaluateHandle(() => {
        const sampled = new Promise<{ at: number; running: string[]; colours: string[] }[]>(
          (resolve) => {
            const selector = "html, body, .engage-button, .button, .site-tool";
            const samples: { at: number; running: string[]; colours: string[] }[] = [];
            const read = (start: number) =>
              samples.push({
                at: Math.round(performance.now() - start),
                running: document
                  .getAnimations()
                  .filter(
                    (a) =>
                      a instanceof CSSTransition &&
                      /^(color|background-color)$/.test(a.transitionProperty),
                  )
                  .map((a) => (a as CSSTransition).transitionProperty),
                colours: [...document.querySelectorAll(selector)].map((element) => {
                  const style = getComputedStyle(element);
                  return `${style.color} ${style.backgroundColor}`;
                }),
              });
            const observer = new MutationObserver(() => {
              observer.disconnect();
              const start = performance.now();
              read(start);
              const frame = () => {
                read(start);
                if (performance.now() - start < 200) requestAnimationFrame(frame);
                else resolve(samples);
              };
              requestAnimationFrame(frame);
            });
            observer.observe(document.documentElement, {
              attributes: true,
              attributeFilter: ["data-theme"],
            });
          },
        );
        return { sampled };
      });
      await page.keyboard.press("Enter");
      const samples = await watching.evaluate(({ sampled }) => sampled);
      await expect(page.locator("html")).toHaveAttribute("data-theme", to);
      const final = samples.at(-1)!.colours;
      for (const sample of samples) {
        expect(sample.running, `to ${to} at ${sample.at} ms`).toEqual([]);
        expect(sample.colours, `to ${to} at ${sample.at} ms`).toEqual(final);
      }
    }
  } finally {
    await context.close();
  }
});
