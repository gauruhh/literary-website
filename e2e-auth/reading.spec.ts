import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { ANSWERED } from "./answered";
import { BASELINE, ROOT, captureBaseline } from "./design-baseline";
import { openTab, quote, signInWithCode, sql } from "./support";

/**
 * Phase 7 P7-5 Batch A: the reading pages' ending, with fabricated placeholder works created
 * here (CI-only local stack).
 * - A standalone work ends: text, closing mark, Read next, reactions, comments, explore and
 *   search, in that order (owner, 2026-12-17).
 * - Read next: the next work in each series or collection first (in the collection's own order,
 *   each work offered once, the names in the author's letter case), then up to two other works
 *   of the same form; never the work itself, a draft, a work in Trash or one not yet released;
 *   a protected work only with its catalogue fields; never "unread".
 * - Chapters carry navigation only; D5 (migration 18): once the author marks the work
 *   complete, the ending follows the final chapter instead of the work's page.
 * - Day-month-year dates in Nepali; the guest prompt appears only when a visitor tries to
 *   react or comment.
 */

test.describe.configure({ mode: "serial" });

const run = Date.now();
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const doc = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });

type Fixture = { id: string; slug: string; title: string };
const poems: Record<"a" | "b" | "c" | "locked" | "draft" | "trash" | "later", Fixture> = {
  a: { id: "", slug: `e2e-read-a-${run}`, title: `Placeholder reading poem A ${run}` },
  b: { id: "", slug: `e2e-read-b-${run}`, title: `Placeholder reading poem B ${run}` },
  c: { id: "", slug: `e2e-read-c-${run}`, title: `Placeholder reading poem C ${run}` },
  locked: { id: "", slug: `e2e-read-locked-${run}`, title: `Placeholder locked poem ${run}` },
  draft: { id: "", slug: `e2e-read-draft-${run}`, title: `Placeholder draft poem ${run}` },
  trash: { id: "", slug: `e2e-read-trash-${run}`, title: `Placeholder trashed poem ${run}` },
  later: { id: "", slug: `e2e-read-later-${run}`, title: `Placeholder later poem ${run}` },
};
const story: Fixture = {
  id: "",
  slug: `e2e-read-story-${run}`,
  title: `Placeholder chaptered story ${run}`,
};
// Single works of two other forms, each with a second work of its form, so every page type
// below has "more of the same form" in its ending.
const singles: Record<"essay" | "essay2" | "otherStory", Fixture> = {
  essay: { id: "", slug: `e2e-read-essay-${run}`, title: `Placeholder reading essay ${run}` },
  essay2: { id: "", slug: `e2e-read-essay2-${run}`, title: `Placeholder second essay ${run}` },
  otherStory: { id: "", slug: `e2e-read-single-${run}`, title: `Placeholder single story ${run}` },
};
const series = { slug: `e2e-read-series-${run}`, title: `Placeholder reading series ${run}` };
// A collection (not a series) in its own order, with hidden works between the listed ones: it
// shares A's next work and B's previous work with the series. Its slug sorts first.
const collection = {
  slug: `e2e-read-collection-${run}`,
  title: `Placeholder reading Collection ${run}`,
};
const CHAPTERS = ["one", "two", "three"] as const;

function insertWork(
  kind: string,
  work: Fixture,
  publishedAt: string,
  options: {
    status?: "published" | "draft";
    deleted?: boolean;
    access?: "public" | "protected";
  } = {},
) {
  const published = (options.status ?? "published") === "published";
  const body = doc(`Placeholder text of ${work.title} (fabricated).`);
  work.id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, published_doc, published_version, published_at, deleted_at, access_level)
                values (${quote(kind)}, ${published ? "'published'" : "'draft'"}, ${quote(work.slug)}, 'en', ${quote(work.title)},
                        ${published ? `${quote(body)}::jsonb` : "null"}, ${published ? "1" : "null"},
                        ${published ? `${quote(publishedAt)}::timestamptz` : "null"},
                        ${options.deleted ? "now()" : "null"}, ${quote(options.access ?? "public")}) returning id),
          d as (insert into public.work_drafts (work_id, title, doc) select id, ${quote(work.title)}, ${quote(body)}::jsonb from w)
     select id from w`,
  );
}

/** The given parts are all on the page, in this order. */
async function inOrder(page: Page, selectors: string[]) {
  const positions = await page.evaluate((list) => {
    const all = Array.from(document.querySelectorAll("*"));
    return list.map((selector) => all.indexOf(document.querySelector(selector)!));
  }, selectors);
  for (const [index, position] of positions.entries()) {
    expect(position, `${selectors[index]} is on the page`).toBeGreaterThanOrEqual(0);
  }
  expect(positions, selectors.join(" < ")).toEqual([...positions].sort((a, b) => a - b));
}

async function visitorPage(browser: Browser, path: string) {
  const context = await browser.newContext({ storageState: ANSWERED });
  const page = await context.newPage();
  await page.goto(path);
  return { page, close: () => context.close() };
}

async function setCompletion(page: Page, state: "unset" | "ongoing" | "complete") {
  await page.goto(`/admin/works/${story.id}`);
  await openTab(page, "Details");
  const form = page.locator("[data-testid=completion]");
  await expect(form.getByRole("button", { name: "Save completion status" })).toBeEnabled();
  await form.getByLabel("Completion status").selectOption(state);
  await form.getByRole("button", { name: "Save completion status" }).click();
  await expect(form.getByRole("status")).toHaveText("Completion status saved.");
}

// The ending's order (owner, 2026-12-17, replacing Batch A's): reactions, comments, Read next
// (the collections' next and previous, then more of the same form), then all of the form and
// search.
const AFTER_TEXT = [
  "[data-testid=engagement-toolbar]",
  "[data-testid=comments]",
  "[data-testid=read-next]",
  "[data-testid=read-next-others]",
  "[data-testid=explore-links]",
];
const ENDING = ["[data-testid=end-mark]", ...AFTER_TEXT];

test("set up: placeholder poems in a series, a protected poem, hidden poems and a chaptered story", async ({
  page,
}) => {
  test.setTimeout(150_000);
  // Newest first: A, B, C, then (C's older neighbours) the trashed and the protected poem.
  const base = Date.now() - 2_000;
  const at = (ms: number) => new Date(base - ms).toISOString();
  insertWork("poem", poems.a, at(0));
  insertWork("poem", poems.b, at(1));
  insertWork("poem", poems.c, at(2));
  insertWork("poem", poems.trash, at(3), { deleted: true });
  insertWork("poem", poems.locked, at(4), { access: "protected" });
  insertWork("poem", poems.draft, at(0), { status: "draft" });
  insertWork("poem", poems.later, new Date(Date.now() + 86_400_000).toISOString());
  sql(
    `with c as (insert into public.collections (kind, status, slug, lang, title, published_at)
                values ('series', 'published', ${quote(series.slug)}, 'en', ${quote(series.title)}, now()) returning id)
     insert into public.collection_items (collection_id, work_id, position)
     select c.id, w.id, w.position from c,
       (values (${quote(poems.a.id)}::uuid, 1), (${quote(poems.b.id)}::uuid, 2)) as w(id, position)`,
  );
  sql(
    `with c as (insert into public.collections (kind, status, slug, lang, title, published_at)
                values ('collection', 'published', ${quote(collection.slug)}, 'en', ${quote(collection.title)}, now()) returning id)
     insert into public.collection_items (collection_id, work_id, position)
     select c.id, w.id, w.position from c,
       (values (${quote(poems.a.id)}::uuid, 1), (${quote(poems.draft.id)}::uuid, 2), (${quote(poems.b.id)}::uuid, 3),
               (${quote(poems.trash.id)}::uuid, 4), (${quote(poems.c.id)}::uuid, 5), (${quote(poems.later.id)}::uuid, 6)) as w(id, position)`,
  );
  insertWork("story", story, at(10));
  insertWork("essay", singles.essay, at(11));
  insertWork("essay", singles.essay2, at(12));
  insertWork("story", singles.otherStory, at(13));
  for (const [index, name] of CHAPTERS.entries()) {
    const title = `Placeholder chapter ${name} ${run}`;
    const body = doc(`Placeholder text of chapter ${name} (fabricated).`);
    sql(
      `with s as (insert into public.work_sections (work_id, position, slug, status, title, published_doc, published_at)
                  values (${quote(story.id)}, ${index + 1}, ${quote(name)}, 'published', ${quote(title)}, ${quote(body)}::jsonb, now())
                  returning id)
       insert into public.work_section_drafts (section_id, title, doc) select id, ${quote(title)}, ${quote(body)}::jsonb from s`,
    );
  }
  // The administrator saves the story's (not set) status: this also expires the cached
  // catalogue, so Read next lists the works created above.
  await signInWithCode(page);
  await setCompletion(page, "unset");
});

test("a poem ends with the closing mark, reactions, comments, Read next, then explore and search", async ({
  browser,
}) => {
  const { page, close } = await visitorPage(browser, `/en/works/${poems.a.slug}`);
  await inOrder(page, ENDING);
  // Read next keeps its own order: the series' and collection's next and previous works (with
  // "All works in …"), then more of the same form.
  await inOrder(page, ["[data-testid=collection-nav]", "[data-testid=read-next-others]"]);
  // The title opening: the way back, the facts with a day-month-year date.
  await expect(
    page.locator(".reading-head").getByRole("link", { name: "All poetry" }),
  ).toHaveAttribute("href", "/en/poetry");
  await expect(page.getByTestId("reading-meta")).toHaveText(
    /^Published \d{1,2} [A-Z][a-z]{2} \d{4}/,
  );
  await expect(page.getByTestId("end-mark")).toHaveCount(1);

  // Read next: the next work in the series and the collection first, then other poems. B is
  // next in both, so it is offered once (under the collection, whose slug sorts first), and
  // each keeps its link to all its works.
  const readNext = page.getByTestId("read-next");
  const nav = readNext.getByTestId("collection-nav");
  await expect(nav).toHaveCount(2);
  const next = nav.getByRole("link", { name: /^Next in/ });
  await expect(next).toHaveCount(1);
  await expect(next).toHaveAttribute("href", `/en/works/${poems.b.slug}`);
  await expect(readNext.locator(`a[href="/en/works/${poems.b.slug}"]`)).toHaveCount(1);
  await expect(nav.getByRole("link", { name: /^Previous/ })).toHaveCount(0);
  for (const listed of [series, collection]) {
    await expect(nav.getByRole("link", { name: `All works in ${listed.title}` })).toHaveAttribute(
      "href",
      `/en/collections/${listed.slug}`,
    );
  }
  // The collection's name as the author wrote it, never in capitals (innerText applies CSS).
  const label = next.locator(".read-next-label");
  expect(await label.innerText()).toBe(`Next in ${collection.title}`);
  await inOrder(page, ["[data-testid=collection-nav]", "[data-testid=read-next-others]"]);
  const others = readNext.getByTestId("read-next-work");
  expect(await others.count()).toBeGreaterThan(0);
  expect(await others.count()).toBeLessThanOrEqual(2);
  const hrefs = await others
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  for (const hidden of [poems.a, poems.b, poems.draft, poems.trash, poems.later]) {
    expect(hrefs).not.toContain(`/en/works/${hidden.slug}`);
  }
  for (const href of hrefs) {
    const slug = href!.split("/").pop()!;
    expect(
      sql(
        `select kind || ':' || status || ':' || (deleted_at is null) || ':' || (published_at <= now()) from public.works where slug = ${quote(slug)}`,
      ),
    ).toBe("poem:published:true:true");
  }
  // Reactions, then the field to write (owner, 2026-12-17). A work without comments shows no list
  // and no empty message (owner, 2026-12-27); field before comments: reader-account.spec.ts, C4.
  await inOrder(page, ["[data-testid=engagement-toolbar]", ".comment-start"]);
  const commented = await page.getByTestId("comment").count();
  await expect(page.locator(".comment-list")).toHaveCount(commented > 0 ? 1 : 0);

  // Nothing here knows what a reader has read.
  expect(await page.locator("main").innerText()).not.toMatch(/unread|not read/i);

  const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  expect(axe.violations).toEqual([]);
  await close();
});

test("Read next: the series' previous work, and a protected poem with its catalogue fields only", async ({
  browser,
}) => {
  // B: the series ends here; in the collection's own order the draft before B and the trashed
  // poem after it are skipped, so C is next. A is previous in both and offered once.
  const second = await visitorPage(browser, `/en/works/${poems.b.slug}`);
  const nav = second.page.getByTestId("collection-nav");
  await expect(nav.getByRole("link", { name: /^Next in/ })).toHaveAttribute(
    "href",
    `/en/works/${poems.c.slug}`,
  );
  await expect(nav.getByRole("link", { name: /^Previous/ })).toHaveCount(1);
  await expect(nav.getByRole("link", { name: /^Previous/ })).toHaveAttribute(
    "href",
    `/en/works/${poems.a.slug}`,
  );
  const secondLinks = await second.page
    .getByTestId("read-next")
    .locator("a[href^='/en/works/']")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(new Set(secondLinks).size, "no work is offered twice").toBe(secondLinks.length);
  expect(secondLinks).not.toContain(`/en/works/${poems.b.slug}`);
  await second.close();

  // C ends the collection (the poem after it is not yet released); the poems published just
  // before it come first (the trashed one is never listed), so the protected poem is the first
  // suggestion.
  const path = `/en/works/${poems.c.slug}`;
  const { page, close } = await visitorPage(browser, path);
  const cNav = page.getByTestId("collection-nav");
  await expect(cNav).toHaveCount(1);
  await expect(cNav.getByRole("link", { name: /^Next in/ })).toHaveCount(0);
  await expect(cNav.getByRole("link", { name: /^Previous/ })).toHaveAttribute(
    "href",
    `/en/works/${poems.b.slug}`,
  );
  const first = page.getByTestId("read-next-work").first();
  await expect(first.getByRole("link")).toHaveText(poems.locked.title);
  await expect(first.getByRole("link")).toHaveAttribute("href", `/en/works/${poems.locked.slug}`);
  await expect(first.getByTestId("protected-badge")).toBeVisible();
  await expect(first.locator("img")).toHaveCount(0);
  await expect(first).not.toContainText("min read");
  await expect(first).not.toContainText("Placeholder text of");
  // Nor anywhere in the page's HTML and data: no text, no reading time of the protected poem.
  const html = await (await page.request.get(path)).text();
  expect(html).toContain(poems.locked.title);
  expect(html).not.toContain(`Placeholder text of ${poems.locked.title}`);
  for (const hidden of [poems.draft, poems.trash, poems.later]) {
    expect(html).not.toContain(hidden.slug);
  }
  await close();
});

test("Nepali: a day-month-year date in Nepali digits; axe is clean", async ({ browser }) => {
  const { page, close } = await visitorPage(browser, `/ne/works/${poems.a.slug}`);
  const meta = page.getByTestId("reading-meta");
  await expect(meta).toHaveText(
    /^प्रकाशित [०-९]{1,2} (जनवरी|फेब्रुअरी|मार्च|अप्रिल|मे|जुन|जुलाई|अगस्ट|सेप्टेम्बर|अक्टोबर|नोभेम्बर|डिसेम्बर) [०-९]{4}/,
  );
  expect(await meta.innerText()).not.toMatch(/[0-9]/);
  await inOrder(page, ENDING);
  const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  expect(axe.violations).toEqual([]);
  await close();
});

test("the guest prompt opens only when a visitor tries to react or comment", async ({
  browser,
}) => {
  for (const locale of ["en", "ne"] as const) {
    const path = `/${locale}/works/${poems.a.slug}`;
    const { page, close } = await visitorPage(browser, path);
    const prompt = page.getByTestId("guest-prompt");
    await expect(prompt).toBeHidden();
    const like = page.locator('[data-testid="reactions"][data-ready]').getByTestId("like");
    await expect(like).toHaveAccessibleName(locale === "en" ? "Like" : "मन पराउनुहोस्");
    await like.focus();
    await page.keyboard.press("Enter");
    await expect(prompt).toBeVisible();
    await expect(
      prompt.locator(`a[href="/${locale}/account/sign-in?next=${encodeURIComponent(path)}"]`),
    ).toBeVisible();
    const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(axe.violations).toEqual([]);
    if (BASELINE) {
      // Evidence for the owner's review (design-review.yml only).
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
        const file = `${ROOT}/baseline/reading-guest-prompt/${locale}-light-${width}.jpg`;
        mkdirSync(`${ROOT}/baseline/reading-guest-prompt`, { recursive: true });
        await page.screenshot({ path: file, type: "jpeg", quality: 82 });
      }
    }
    await page.keyboard.press("Escape");
    await expect(prompt).toBeHidden();
    await page.locator(".comment-start").click();
    await expect(prompt).toBeVisible();
    await prompt.locator(".guest-prompt-cancel").click();
    await expect(prompt).toBeHidden();
    await close();
  }
  await captureBaseline(browser, "reading-poem-series", `/ne/works/${poems.a.slug}`);
});

test("P7-5 E1: cards and Read next move a little on hover; the toolbar stays still", async ({
  browser,
}) => {
  const translate = (page: Page, selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).translate);
  const shots = async (page: Page, name: string) => {
    if (!BASELINE) return;
    // Evidence for the owner's review (design-review.yml only).
    mkdirSync(`${ROOT}/baseline/e1-hover`, { recursive: true });
    await page.screenshot({
      path: `${ROOT}/baseline/e1-hover/${name}-1440.jpg`,
      type: "jpeg",
      quality: 82,
    });
  };

  // A card (Recently published): the cover rises 2 px; the title turns scarlet, with no line.
  const catalogue = await visitorPage(browser, "/en/latest");
  await catalogue.page.setViewportSize({ width: 1440, height: 900 });
  const card = catalogue.page.locator(".card:has(.card-art)").first();
  await expect(card).toBeVisible();
  await card.hover();
  await expect.poll(() => translate(catalogue.page, ".card:hover .card-art")).toBe("0px -2px");
  await expect.poll(() => ink(card.locator(".card-link"))).toBe(ACCENT);
  await shots(catalogue.page, "card-hover");
  await catalogue.close();

  // Read next: the arrow moves 3 px. The toolbar: nothing moves when the page loads, and its
  // buttons keep their size when pressed (the choice of reactions: engagement.spec.ts).
  const { page, close } = await visitorPage(browser, `/en/works/${poems.a.slug}`);
  await page.setViewportSize({ width: 1440, height: 900 });
  const like = page.locator('[data-testid="reactions"][data-ready]').getByTestId("like");
  await expect(like).toBeEnabled();
  expect(
    await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => (a.effect as KeyframeEffect | null)?.target?.closest?.(".engagement"))
          .length,
    ),
  ).toBe(0);
  const next = page.locator(".read-next-primary").first();
  await next.hover();
  await expect
    .poll(() => translate(page, ".read-next-primary:hover .read-next-arrow"))
    .toMatch(/^3px /);
  await expect.poll(() => ink(page.locator(".read-next-title").first())).toBe(ON_SURFACE);
  await shots(page, "read-next-hover");
  await like.hover();
  await page.mouse.down();
  await expect.poll(() => like.evaluate((el) => el.matches(":active"))).toBe(true);
  expect(await like.evaluate((el) => getComputedStyle(el).scale)).toBe("none");
  await page.mouse.up();
  await expect(page.getByTestId("guest-prompt")).toBeVisible();
  await page.keyboard.press("Escape");
  await close();
});

// One colour feedback (owner, P7-8 B, 2026-12-28): scarlet under the pointer and while pressed,
// back at rest afterwards, no line under a standalone link, no movement.
// Small text takes the closest readable red (2026-12-28), another one on the quiet surface.
const ACCENT = "224 0 22";
const ON_SURFACE = "200 0 26";
const QUIET = ".read-next-primary, .read-next-card, .chapter-card, .chapter-nav-next";
/** "r g b": a mixed colour is written color(srgb …), not rgb(…). */
function ink(target: Locator) {
  return target.evaluate((el) => {
    const value = getComputedStyle(el).color;
    const numbers = value.match(/[\d.]+(?:e-?\d+)?/g)!.slice(0, 3);
    return numbers
      .map((n) => Math.round(Number(n) * (value.startsWith("color(") ? 255 : 1)))
      .join(" ");
  });
}
const line = (target: Locator) =>
  target.evaluate((el) => {
    const s = getComputedStyle(el);
    return s.textDecorationLine === "none" ? "none" : "line";
  });

test("P7-8 B: work, chapter, series and recommendation links answer in scarlet, without a line", async ({
  browser,
}) => {
  const checks: [string, string[]][] = [
    [
      `/en/works/${poems.a.slug}`,
      [
        ".work-membership a",
        ".read-next-title",
        ".read-next-card .card-link",
        ".explore-links a",
        "[data-testid=comment-button]",
      ],
    ],
    [`/en/works/${story.slug}`, ["[data-testid=chapters] a"]],
    [`/en/works/${story.slug}/two`, [".reading-back", ".chapter-nav-title"]],
  ];
  for (const [path, targets] of checks) {
    const { page, close } = await visitorPage(browser, path);
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const selector of targets) {
      const target = page.locator(selector).first();
      await expect(target, selector).toBeVisible();
      await target.scrollIntoViewIfNeeded();
      const resting = await ink(target);
      const quiet = await target.evaluate((el, cards) => el.closest(cards) !== null, QUIET);
      const accent = quiet ? ON_SURFACE : ACCENT;
      const size = await target.boundingBox();
      expect(resting, selector).not.toBe(accent);
      expect(await line(target), selector).toBe("none");
      await target.hover();
      await expect.poll(() => ink(target), selector).toBe(accent);
      await page.mouse.down();
      await expect.poll(() => ink(target), selector).toBe(accent);
      expect(await line(target), selector).toBe("none");
      expect(await target.boundingBox(), selector).toEqual(size);
      await page.mouse.move(1, 1);
      await page.mouse.up();
      await expect.poll(() => ink(target), selector).toBe(resting);
    }
    await close();
  }
  // A link inside a sentence keeps its line (WCAG 1.4.1).
  const locked = await visitorPage(browser, `/en/works/${poems.locked.slug}`);
  expect(await line(locked.page.locator(".access-box-text a").first())).toBe("line");
  await locked.close();
});

async function expectNoEnding(page: Page) {
  for (const part of ["read-next", "reactions", "comments", "explore-links", "guest-prompt"]) {
    await expect(page.getByTestId(part), part).toHaveCount(0);
  }
}

test("other single works end in the same order, in both languages", async ({ browser }) => {
  for (const path of [
    `/en/works/${singles.essay.slug}`,
    `/ne/works/${singles.essay.slug}`,
    `/en/works/${singles.otherStory.slug}`,
  ]) {
    const { page, close } = await visitorPage(browser, path);
    await inOrder(page, ENDING);
    await close();
  }
  await captureBaseline(browser, "reading-essay", `/ne/works/${singles.essay.slug}`);
});

test("chapters carry navigation only; the ending stays on the work's page while not complete", async ({
  browser,
}) => {
  const landing = await visitorPage(browser, `/en/works/${story.slug}`);
  await expect(landing.page.getByTestId("completion-label")).toHaveCount(0);
  // The work's page: the chapter list, then the ending in the new order.
  await inOrder(landing.page, ["[data-testid=chapters]", ...AFTER_TEXT]);
  await expect(landing.page.getByTestId("reactions")).toHaveCount(1);
  await expect(landing.page.getByTestId("comments")).toHaveCount(1);
  await landing.close();
  await captureBaseline(browser, "reading-chaptered", `/ne/works/${story.slug}`);
  for (const chapter of ["two", "three"]) {
    const { page, close } = await visitorPage(browser, `/en/works/${story.slug}/${chapter}`);
    await expect(page.getByRole("navigation", { name: "Chapters of this work" })).toBeVisible();
    // Read next starts with the next chapter, in the chapter's own navigation.
    const following = page.locator("nav.chapter-nav a[rel=next]");
    if (chapter === "two") {
      await expect(following).toHaveAttribute("href", `/en/works/${story.slug}/three`);
    } else {
      await expect(following).toHaveCount(0);
    }
    await expect(page.getByTestId("end-mark")).toHaveCount(1);
    await expect(page.getByTestId("end-mark")).not.toContainText("The story ends here.");
    await expectNoEnding(page);
    await close();
  }
});

test("D5: a complete work's ending follows its final chapter; ongoing keeps it on the work's page", async ({
  browser,
  page,
}) => {
  test.setTimeout(150_000);
  await signInWithCode(page);
  await setCompletion(page, "complete");

  const landing = await visitorPage(browser, `/en/works/${story.slug}`);
  await expect(landing.page.getByTestId("completion-label")).toHaveText("Complete");
  await expect(landing.page.getByTestId("chapters").getByRole("link")).toHaveCount(3);
  await expectNoEnding(landing.page);
  await landing.close();

  const final = await visitorPage(browser, `/en/works/${story.slug}/three`);
  await expect(final.page.getByTestId("end-mark")).toContainText("The story ends here.");
  // D5 unchanged: the closing mark and the chapter navigation, then the ending.
  await inOrder(final.page, ["[data-testid=end-mark]", "nav.chapter-nav", ...AFTER_TEXT]);
  await expect(final.page.getByTestId("guest-prompt")).toHaveCount(1);
  const axe = await new AxeBuilder({ page: final.page }).withTags(AXE_TAGS).analyze();
  expect(axe.violations).toEqual([]);
  await final.close();
  await captureBaseline(browser, "reading-final-chapter", `/ne/works/${story.slug}/three`);

  const middle = await visitorPage(browser, `/en/works/${story.slug}/two`);
  await expectNoEnding(middle.page);
  await middle.close();

  const nepali = await visitorPage(browser, `/ne/works/${story.slug}`);
  await expect(nepali.page.getByTestId("completion-label")).toHaveText("पूरा");
  await nepali.close();

  await setCompletion(page, "ongoing");
  const ongoing = await visitorPage(browser, `/en/works/${story.slug}`);
  await expect(ongoing.page.getByTestId("completion-label")).toHaveText("Ongoing");
  await expect(ongoing.page.getByTestId("reactions")).toHaveCount(1);
  await ongoing.close();
  const notFinal = await visitorPage(browser, `/en/works/${story.slug}/three`);
  await expectNoEnding(notFinal.page);
  await notFinal.close();

  // Not set again: no label, today's placement.
  await setCompletion(page, "unset");
  const cleared = await visitorPage(browser, `/en/works/${story.slug}`);
  await expect(cleared.page.getByTestId("completion-label")).toHaveCount(0);
  await expect(cleared.page.getByTestId("reactions")).toHaveCount(1);
  await cleared.close();
});
