import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { captureBaseline } from "./design-baseline";
import { env, quote, signInWithCode, sql } from "./support";

/**
 * Phase 7 P7-5 F (owner, 2026-12-25): opening pages, chapter navigation and collection links,
 * with fabricated, labelled placeholder works only.
 *
 * - A chaptered work opens with Start reading; with a saved place, Continue reading takes
 *   exactly its place and Start from the beginning appears, and nothing on the page moves.
 *   Starting over keeps the saved place until the reader scrolls there.
 * - The chapter list: beside the text on wide screens (the text column does not move), folded
 *   above it on phones; the current chapter marked; a 60-chapter story shows the chapters near
 *   the current one, with every other chapter one step away and none fetched ahead.
 * - Manga: chapter cards without pictures, the page before the list, and the compact footer
 *   between chapters only (also after moving within the site).
 * - Reading times: a chapter's, a work's and a collection's, only where every part is a public
 *   text; none for a protected work, not even for the reader who has access.
 * - Collections: a line under the title, other collections and the way to all of them.
 */

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const run = Date.now();
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const SECRET = `zqreadingnavsecret${run}`;
/** A reading time, as either interface language writes it. */
const TIME = /min read|मिनेट पठन/;

const story = { id: "", slug: `e2e-nav-story-${run}`, title: `Placeholder nav story ${run}` };
const long = { id: "", slug: `e2e-nav-long-${run}`, title: `Placeholder sixty chapters ${run}` };
const manga = { id: "", slug: `e2e-nav-manga-${run}`, title: `Placeholder nav manga ${run}` };
const locked = { id: "", slug: `e2e-nav-locked-${run}`, title: `Placeholder nav locked ${run}` };
const texts = { id: "", slug: `e2e-nav-texts-${run}`, title: `Placeholder nav texts ${run}` };
const mixed = { id: "", slug: `e2e-nav-mixed-${run}`, title: `Placeholder nav mixed ${run}` };
const third = { id: "", slug: `e2e-nav-third-${run}`, title: `Placeholder nav third ${run}` };
type Item = typeof story;

const words = (count: number, extra = "") =>
  `Placeholder${extra ? ` ${extra}` : ""} ${"fabricated ".repeat(count - 1).trim()}`;
const doc = (...paragraphs: string[]) =>
  JSON.stringify({
    type: "doc",
    content: paragraphs.map((text) => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    })),
  });

function insertWork(item: Item, kind: "story" | "manga", access: "public" | "protected") {
  item.id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, excerpt, published_doc, published_version, published_at, access_level)
                values (${quote(kind)}, 'published', ${quote(item.slug)}, 'en', ${quote(item.title)}, 'Placeholder description (fabricated).',
                        '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb, 1, now() - interval '3 seconds', ${quote(access)})
                returning id),
          d as (insert into public.work_drafts (work_id, title) select id, ${quote(item.title)} from w)
     select id from w`,
  );
}

/** Published text chapters c-1 to c-`count` with the same text, in one or more equal parts. */
function insertChapters(item: Item, count: number, body: string, parts = 0) {
  if (parts > 0) {
    sql(
      `insert into public.work_parts (work_id, position, slug, title)
       select ${quote(item.id)}, n, 'part-' || n, 'Placeholder part ' || n from generate_series(1, ${parts}) n`,
    );
  }
  sql(
    `insert into public.work_sections (work_id, position, slug, status, title, published_doc, published_at, part_id)
     select ${quote(item.id)}, n, 'c-' || n, 'published', 'Placeholder chapter ' || n, ${quote(body)}::jsonb, now(), p.id
     from generate_series(1, ${count}) n
     left join public.work_parts p on p.work_id = ${quote(item.id)}
       and p.position = (n - 1) / ${count / Math.max(parts, 1)} + 1`,
  );
}

function insertCollection(item: Item, kind: "series" | "collection", works: Item[]) {
  item.id = sql(
    `with c as (insert into public.collections (kind, status, slug, lang, title, published_at)
                values (${quote(kind)}, 'published', ${quote(item.slug)}, 'en', ${quote(item.title)}, now()) returning id)
     select id from c`,
  );
  for (const [index, work] of works.entries()) {
    sql(
      `insert into public.collection_items (collection_id, work_id, position)
       values (${quote(item.id)}, ${quote(work.id)}, ${index + 1})`,
    );
  }
}

async function visit(browser: Browser, path: string, viewport = DESKTOP) {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport,
  });
  const page = await context.newPage();
  await page.goto(path);
  return { page, close: () => context.close() };
}

const noSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
const accessible = async (page: Page) =>
  expect(
    (await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
const savedChapter = (page: Page, item: Item) =>
  page.evaluate(
    (id) =>
      (JSON.parse(localStorage.getItem(`resume:${id}`) ?? "{}") as { chapter?: string }).chapter,
    item.id,
  );
const listTop = (page: Page) =>
  page.getByTestId("chapters").evaluate((e) => e.getBoundingClientRect().top + window.scrollY);

test("set up: fabricated chaptered works, a protected one and three collections", async ({
  page,
}) => {
  insertWork(story, "story", "public");
  // 460 words at 230 a minute: 2 minutes a chapter.
  insertChapters(story, 3, doc(words(230), words(230)));
  insertWork(long, "story", "public");
  insertChapters(long, 60, doc(words(230)), 2);
  insertWork(locked, "story", "protected");
  insertChapters(locked, 2, doc(words(460, SECRET)));
  insertWork(manga, "manga", "public");
  // An image page whose picture does not exist: these tests look at the pages around it.
  const pages = JSON.stringify({
    type: "manga",
    pages: [
      {
        id: "p1",
        img: [{ id: "00000000-0000-4000-8000-00000000f001", w: 800 }],
        w: 800,
        h: 1200,
        alt: { ne: "", en: "Placeholder page" },
      },
    ],
    media: [],
  });
  sql(
    `insert into public.work_sections (work_id, position, slug, status, title, published_manga_doc, published_at)
     select ${quote(manga.id)}, n, 'm-' || n, 'published', 'Placeholder manga chapter ' || n, ${quote(pages)}::jsonb, now()
     from generate_series(1, 3) n`,
  );
  insertCollection(texts, "series", [story, long]);
  insertCollection(mixed, "collection", [story, manga]);
  insertCollection(third, "collection", [story, locked]);
  // Saving a collection's details through the dashboard expires the cached catalogue.
  await signInWithCode(page);
  await page.goto(`/admin/collections/${texts.id}`);
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Details saved." })).toBeVisible();
});

test.afterAll(() => {
  for (const item of [texts, mixed, third]) {
    if (item.id) sql(`delete from public.collections where id = ${quote(item.id)}`);
  }
  for (const item of [story, long, manga, locked]) {
    if (item.id) sql(`delete from public.works where id = ${quote(item.id)}`);
  }
});

for (const [name, viewport] of [
  ["desktop", DESKTOP],
  ["phone", PHONE],
] as const) {
  test(`${name}: Start, Continue and Start from the beginning, and nothing moves`, async ({
    browser,
  }) => {
    const { page, close } = await visit(browser, `/en/works/${story.slug}`, viewport);
    const start = page.getByTestId("start-reading");
    const over = page.getByTestId("start-over");
    const resume = page.getByTestId("resume").getByRole("link");
    // A new reader: one action. The times of the chapters are added up.
    await expect(start).toHaveAttribute("href", `/en/works/${story.slug}/c-1`);
    await expect(over).toBeHidden();
    await expect(page.getByTestId("reading-meta")).toContainText("3 chapters");
    await expect(page.getByTestId("reading-meta")).toContainText("6 min read");
    await noSidewaysScroll(page);
    const top = await listTop(page);
    const box = (await start.boundingBox())!;

    await page.goto(`/en/works/${story.slug}/c-2`);
    await expect.poll(() => savedChapter(page, story), { timeout: 15_000 }).toBe("c-2");
    await page.goto(`/en/works/${story.slug}`);
    await expect(resume).toHaveAttribute("href", `/en/works/${story.slug}/c-2`);
    await expect(start).toBeHidden();
    await expect(over).toBeVisible();
    const taken = (await resume.boundingBox())!;
    expect([taken.x, taken.y, taken.height]).toEqual([box.x, box.y, box.height]);
    expect(await listTop(page)).toBe(top);
    await noSidewaysScroll(page);

    // Starting over: the top of the first chapter; only a look keeps the saved place.
    await over.click();
    await expect(page).toHaveURL(new RegExp(`${story.slug}/c-1#start$`));
    await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText(
      "Placeholder chapter 1",
    );
    await page.goto(`/en/works/${story.slug}`);
    await expect(resume).toHaveAttribute("href", `/en/works/${story.slug}/c-2`);
    // Reading on there moves it.
    await over.click();
    await expect(page).toHaveURL(/#start$/);
    await expect(page.getByTestId("chapter")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 200));
    await expect.poll(() => savedChapter(page, story), { timeout: 15_000 }).toBe("c-1");
    await close();
  });
}

test("a very long word in a title never makes a page wider than a phone", async ({ browser }) => {
  const { page, close } = await visit(browser, "/en/stories", { width: 320, height: 800 });
  for (const path of [
    "/en",
    "/en/stories",
    "/en/latest",
    `/en/works/${story.slug}`,
    `/en/works/${story.slug}/c-2`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toBeVisible();
    // Every visible title becomes one long word (nothing is stored), except in the works' own texts.
    // Parts of the page may still be arriving.
    const lengthen = () =>
      page.evaluate(() => {
        const walker = document.createTreeWalker(
          document.querySelector("main")!,
          NodeFilter.SHOW_TEXT,
        );
        const titles: Text[] = [];
        while (walker.nextNode()) {
          const text = walker.currentNode as Text;
          const title = /placeholder|नमुना/i.test(text.data) && text.data.length <= 90;
          if (title && !text.parentElement!.closest("script, .literary-text")) titles.push(text);
        }
        for (const title of titles) title.data = "अन्तर्राष्ट्रियकरणसम्बन्धी".repeat(4);
        return titles.length;
      });
    await expect.poll(lengthen, { message: path }).toBeGreaterThan(0);
    await noSidewaysScroll(page);
  }
  await close();
});

test("the chapter list: beside the text on wide screens, folded above it on phones", async ({
  browser,
}) => {
  const path = `/en/works/${story.slug}/c-2`;
  const { page, close } = await visit(browser, path);
  const side = page.getByTestId("chapter-side");
  const fold = page.getByTestId("chapter-fold");
  await expect(page.getByText("Chapter 2 of 3", { exact: true })).toBeVisible();
  await expect(page.getByTestId("reading-meta")).toHaveText("2 min read");
  await expect(side).toBeVisible();
  await expect(fold).toBeHidden();
  await expect(side.getByRole("link")).toHaveCount(3);
  const current = side.locator('[aria-current="page"]');
  await expect(current).toHaveCount(1);
  await expect(current).toContainText("Placeholder chapter 2");
  // Marked in the site's scarlet, and never by colour alone (background and aria-current).
  const mark = await current.evaluate((e) => {
    const probe = document.createElement("i");
    probe.style.color = "var(--signature)";
    document.body.append(probe);
    const wanted = getComputedStyle(probe).color;
    probe.remove();
    return { got: getComputedStyle(e).borderInlineStartColor, wanted };
  });
  expect(mark.got).toBe(mark.wanted);
  // The text column stands where it stands without the list, and they never overlap.
  const text = page.getByRole("heading", { level: 1 });
  const before = (await text.boundingBox())!;
  const list = (await side.boundingBox())!;
  expect(list.x).toBeGreaterThanOrEqual(0);
  expect(list.x + list.width).toBeLessThanOrEqual(before.x);
  await side.evaluate((e) => (e.style.display = "none"));
  expect((await text.boundingBox())!.x).toBe(before.x);
  for (const width of [1279, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(side, `${width}`).toBeHidden();
    await expect(fold, `${width}`).toBeVisible();
    await noSidewaysScroll(page);
  }
  await close();

  const phone = await visit(browser, path, PHONE);
  const summary = phone.page.getByTestId("chapter-fold").locator("summary").first();
  await expect(summary).toContainText("All chapters");
  await expect(summary).toContainText("2 / 3");
  await summary.focus();
  await phone.page.keyboard.press("Enter");
  const links = phone.page.getByTestId("chapter-fold").getByRole("link");
  await expect(links).toHaveCount(3);
  await links.nth(2).click();
  await expect(phone.page).toHaveURL(/\/c-3$/);
  await phone.close();
  await captureBaseline(browser, "chapter-navigation", path, { measure: true });
});

test("sixty chapters: the near ones shown, every one reachable, none fetched ahead", async ({
  browser,
}) => {
  for (const viewport of [DESKTOP, PHONE]) {
    const context = await browser.newContext({
      storageState: { cookies: [], origins: [] },
      viewport,
    });
    const page = await context.newPage();
    const asked = new Set<string>();
    page.on("request", (request) => {
      const match = new URL(request.url()).pathname.match(new RegExp(`${long.slug}/(c-\\d+)$`));
      if (match) asked.add(match[1]!);
    });
    // The work's page lists all sixty; scrolling past them fetches none.
    await page.goto(`/en/works/${long.slug}`);
    await expect(page.getByTestId("chapters").getByRole("link")).toHaveCount(60);
    await page.waitForLoadState("networkidle");
    for (let y = 0; y < 4000; y += 500) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(50);
    }
    await page.waitForLoadState("networkidle");
    // "Start reading" (the next step) may be prepared; no other chapter.
    expect([...asked].filter((slug) => slug !== "c-1")).toEqual([]);

    asked.clear();
    await page.goto(`/en/works/${long.slug}/c-30`);
    const wide = viewport === DESKTOP;
    const list = page.getByTestId(wide ? "chapter-side" : "chapter-fold");
    if (!wide) await list.locator("summary").first().click();
    await expect(list.locator('[aria-current="page"]')).toBeVisible();
    await expect(list.locator('[aria-current="page"]')).toContainText("Placeholder chapter 30");
    await expect(list.getByRole("link").filter({ visible: true })).toHaveCount(10);
    await expect(
      list.getByText("Placeholder part 1", { exact: true }).filter({ visible: true }),
    ).toHaveCount(1);
    await page.waitForLoadState("networkidle");
    // Only the chapter's own next and previous links may prepare a chapter.
    expect([...asked].filter((slug) => !["c-29", "c-30", "c-31"].includes(slug))).toEqual([]);
    await noSidewaysScroll(page);
    await list.getByText("Later chapters").click();
    await list.getByRole("link", { name: /Placeholder chapter 60$/ }).click();
    await expect(page).toHaveURL(/\/c-60$/);
    await context.close();
  }
  await captureBaseline(browser, "chapter-navigation-60", `/en/works/${long.slug}/c-30`);
});

test("manga: cards without pictures, the page first, the compact footer between chapters", async ({
  browser,
}) => {
  const { page, close } = await visit(browser, `/en/works/${manga.slug}`);
  const footer = page.locator(".site-footer");
  await expect(page.getByTestId("work-landing")).toBeVisible();
  await expect(page.getByTestId("work-description")).toBeVisible();
  await expect(page.getByTestId("chapter-card")).toHaveCount(3);
  await expect(page.getByTestId("chapters").locator("img")).toHaveCount(0);
  await expect(page.getByTestId("start-over")).toHaveAttribute("href", /\/m-1#p-1$/);
  await expect(page.getByTestId("reading-meta")).not.toContainText("min read");
  await expect(footer.getByRole("navigation").first()).toBeVisible();

  const compact = async () => {
    await expect(footer.getByRole("navigation").filter({ visible: true })).toHaveCount(0);
    await expect(footer.locator(".site-footer-name")).toBeHidden();
    await expect(footer.locator(".site-footer-tagline")).toBeVisible();
    await expect(footer.locator(".site-footer-copy")).toBeVisible();
    await expect(footer.getByTestId("back-to-top")).toBeVisible();
  };
  const full = async () => {
    await expect(footer.getByRole("navigation").first()).toBeVisible();
    await expect(footer.locator(".site-footer-name")).toBeVisible();
  };
  await page.getByTestId("start-reading").click();
  await expect(page).toHaveURL(/\/m-1/);
  await compact();
  // The page comes before the list, at every width.
  const reader = page.getByTestId("manga-reader").filter({ visible: true });
  const fold = page.getByTestId("chapter-fold").filter({ visible: true });
  await expect(reader).toBeVisible();
  await expect(page.getByTestId("chapter-side")).toHaveCount(0);
  expect((await fold.boundingBox())!.y).toBeGreaterThan((await reader.boundingBox())!.y);
  await fold.locator("summary").first().click();
  await fold.getByRole("link", { name: /Placeholder manga chapter 3$/ }).click();
  await expect(page).toHaveURL(/\/m-3/);
  await full();
  await page.goBack();
  await expect(page).toHaveURL(/\/m-1/);
  await compact();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${manga.slug}$`));
  await full();
  await close();
  await captureBaseline(browser, "manga-landing", `/en/works/${manga.slug}`, { measure: true });
});

test("collections: the line under the title, the whole time, others and all of them", async ({
  browser,
}) => {
  const { page, close } = await visit(browser, `/en/works/${story.slug}`);
  // Three collections hold it: two by name, the rest counted; Read next lists them all.
  const line = page.getByTestId("membership");
  await expect(line.getByRole("link")).toHaveCount(2);
  await expect(line).toContainText("and 1 more");
  await page.goto(`/en/works/${long.slug}`);
  await expect(line).toHaveText(new RegExp(`${texts.title}$`));
  await line.getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/en/collections/${texts.slug}$`));

  // 3 × 2 + 60 × 1 minutes.
  await expect(page.getByTestId("collection-time")).toHaveText("66 min read");
  const others = page.getByTestId("more-collections").getByRole("listitem");
  await expect(others).toHaveCount(2);
  await expect(
    page.getByTestId("more-collections").locator(`a[href$="/${texts.slug}"]`),
  ).toHaveCount(0);
  await expect(page.getByTestId("explore-collections")).toHaveAttribute("href", "/en/collections");

  // On a phone the others are one row that moves sideways; the page does not.
  await page.setViewportSize(PHONE);
  const shelf = page.getByTestId("more-collections");
  const tops = await others.evaluateAll((items) => items.map((e) => e.getBoundingClientRect().top));
  expect(tops[0]).toBe(tops[1]);
  await shelf.scrollIntoViewIfNeeded();
  await shelf.evaluate((e) => (e.scrollLeft = e.scrollWidth));
  await expect.poll(() => shelf.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
  await expect(others.nth(1).getByRole("link")).toBeInViewport();
  await noSidewaysScroll(page);

  // No total where a part is a manga or a protected work.
  for (const item of [mixed, third]) {
    await page.goto(`/en/collections/${item.slug}`);
    await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText(
      item.title,
    );
    await expect(page.getByTestId("collection-time").filter({ visible: true })).toHaveCount(0);
  }
  await close();
  await captureBaseline(browser, "collection-more", `/en/collections/${texts.slug}`, {
    measure: true,
  });
});

test("a protected work shows visitors no time, chapters or membership, and its reader no time", async ({
  browser,
}) => {
  const { page, close } = await visit(browser, `/en/works/${locked.slug}`);
  await expect(page.getByTestId("protected-landing")).toBeVisible();
  for (const id of ["work-actions", "membership", "chapters", "chapter-side", "collection-time"]) {
    await expect(page.getByTestId(id), id).toHaveCount(0);
  }
  const html = await page.content();
  expect(html).not.toMatch(TIME);
  expect(html).not.toContain(SECRET);
  expect(html).not.toContain("Placeholder chapter");

  // Signing in opens the work in the reader's saved language (FR-18), whatever the address
  // asked for: here it asks for the other one.
  const reader = quote(env("E2E_READER_EMAIL"));
  const saved = sql(
    `select s.preferred_locale from public.profile_settings s
     join auth.users u on u.id = s.user_id where u.email = ${reader}`,
  );
  expect(["ne", "en"]).toContain(saved);
  const other = saved === "en" ? "ne" : "en";
  const address = (locale: string) => `/${locale}/account/read/${locked.slug}`;
  await page.goto(address(other));
  const form = page.locator("form[data-ready]");
  await form.locator('input[name="email"]').fill(env("E2E_READER_EMAIL"));
  await form.locator('input[name="password"]').fill(env("E2E_READER_PASSWORD"));
  await form.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`${address(saved)}$`));

  // Signed in without access: the key form, nothing of the text or its chapters.
  await expect(page.getByTestId("protected-locked")).toBeVisible();
  for (const id of ["work-actions", "membership", "chapters", "chapter-side"]) {
    await expect(page.getByTestId(id), id).toHaveCount(0);
  }
  expect(await page.content()).not.toContain(SECRET);

  // With access, by a grant made here (the key itself is protected-works.spec's subject).
  sql(
    `insert into private.work_access_keys (work_id, key_hash, key_version)
     values (${quote(locked.id)}, extensions.crypt('placeholder-test-key', extensions.gen_salt('bf', 6)), 1)
     on conflict (work_id) do update set key_version = 1`,
  );
  sql(
    `insert into private.work_access_grants (user_id, work_id, key_version)
     select id, ${quote(locked.id)}, 1 from auth.users where email = ${reader}`,
  );
  for (const locale of [saved, other]) {
    const base = address(locale);
    await page.goto(base);
    await expect(page).toHaveURL(new RegExp(`${base}$`));
    const start = page.getByTestId("start-reading");
    await expect(start).toHaveAttribute("href", `${base}/c-1`);
    // The line of facts is there, without a time in either language.
    const facts = page.getByTestId("reading-meta");
    await expect(facts).toContainText(locale === "en" ? "2 chapters" : "२ अध्याय");
    await expect(facts).not.toContainText(TIME);
    await expect(page.getByTestId("membership")).toHaveCount(0);
    if (locale === saved) {
      await start.click();
      await expect(page).toHaveURL(new RegExp(`${base}/c-1$`));
    } else {
      // The second time the reader has a saved place: Continue reading stays inside too.
      const resume = page.getByTestId("resume").getByRole("link");
      await expect(resume).toHaveAttribute("href", `${base}/c-2`, { timeout: 15_000 });
      await expect(start).toBeHidden();
      await page.getByTestId("start-over").click();
      await expect(page).toHaveURL(new RegExp(`${base}/c-1#start$`));
    }
    const chapter = page.getByTestId("chapter");
    await expect(chapter).toContainText(SECRET);
    await expect(chapter).not.toContainText(TIME);
    // Navigation stays inside the protected address, in the same language.
    const links = page.getByTestId("chapter-side").getByRole("link");
    await expect(links).toHaveCount(2);
    await expect(links.nth(0)).toHaveAttribute("href", `${base}/c-1`);
    await expect(links.nth(1)).toHaveAttribute("href", `${base}/c-2`);
    await links.nth(1).click();
    await expect(page).toHaveURL(new RegExp(`${base}/c-2$`));
    await expect.poll(() => savedChapter(page, locked), { timeout: 15_000 }).toBe("c-2");
  }
  await close();
});

// Last, each in its own tab: in Playwright's Firefox a scan after many page loads can crash the
// page on any version of the site (Phase 5 review, finding 7); it must not hide the tests above.
// Every state is tried and named even when an earlier one fails, and any failure fails the test.
test("every new page state is accessible, on desktop and phone", async ({ browser }) => {
  test.setTimeout(240_000);
  const chapter = `/en/works/${story.slug}/c-2`;
  const failures: string[] = [];
  for (const [name, path, options] of [
    ["a new reader", `/en/works/${story.slug}`, {}],
    ["a returning reader", `/en/works/${story.slug}`, { saved: true }],
    ["the chapter list", chapter, { unfold: true }],
    ["the long chapter list", `/en/works/${long.slug}/c-30`, { unfold: true }],
    ["the manga opening", `/en/works/${manga.slug}`, {}],
    ["a manga chapter", `/en/works/${manga.slug}/m-1`, {}],
    ["a collection", `/en/collections/${texts.slug}`, {}],
  ] as [string, string, { saved?: boolean; unfold?: boolean }][]) {
    for (const viewport of [DESKTOP, PHONE]) {
      const state = `${name}, ${viewport.width} px`;
      await test.step(state, async () => {
        const context = await browser.newContext({
          storageState: { cookies: [], origins: [] },
          viewport,
        });
        try {
          if (options.saved) {
            await context.addInitScript(
              (key) => localStorage.setItem(key, JSON.stringify({ chapter: "c-2", scroll: 0 })),
              `resume:${story.id}`,
            );
          }
          const page = await context.newPage();
          await page.goto(path);
          if (options.saved) {
            await expect(page.getByTestId("start-over")).toBeVisible({ timeout: 15_000 });
          }
          if (options.unfold && viewport === PHONE) {
            await page.getByTestId("chapter-fold").locator("summary").first().click();
          }
          await accessible(page);
        } catch (error) {
          failures.push(`${state}: ${String(error).slice(0, 600)}`);
        }
        await context.close();
      });
    }
  }
  expect(failures).toEqual([]);
});
