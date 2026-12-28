import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { describeMeasure, fontLimitKb, measure, V1_LIMITS } from "../e2e/support/performance";
import { expect, request as playwrightRequest, test, type Page } from "@playwright/test";
import { PLACEHOLDER_VERSE_NE } from "../src/lib/content/doc/fixtures";
import { ANSWERED } from "./answered";
import {
  adminNav,
  answer,
  createWork,
  openTab,
  pastePlainText,
  quote,
  signInWithCode,
  sql,
} from "./support";
import { captureBaseline } from "./design-baseline";

/**
 * Phase 3 milestone 4 in a real browser against the local stack: preview and version-checked
 * publishing, public /ne and /en pages, independence of published text from later draft edits,
 * chapters (never visible unpublished or under an unpublished work), keyboard reordering,
 * collections, Trash, restore, permanent deletion, ZIP export read by standard tools, and the
 * privacy of previews. Database state is read from Postgres directly. Placeholder text only.
 */

const run = Date.now();
const story = { slug: `e2e-story-${run}`, title: "नमुना कथा (placeholder story)", id: "" };
const poem = { slug: `e2e-poem-${run}`, title: "नमुना कविता (placeholder poem)", id: "" };
const series = { slug: `e2e-series-${run}`, title: "नमुना शृङ्खला (placeholder series)", id: "" };
const essay = { slug: `e2e-essay-${run}`, title: "Placeholder essay (fabricated)", id: "" };
const SHOTS = "test-results/screenshots";
const STORAGE = "test-results/e2e-auth-publishing-session.json";

test.describe.configure({ mode: "serial" });

/* ── Helpers ───────────────────────────────────────────────────────────────────────────── */

const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;

/*
 * Contexts created inside a test inherit its `use` options, including the admin storageState,
 * so visitors get an explicitly empty one (and we check that no cookie is sent).
 */
const NO_SESSION = ANSWERED;

/** A request with no cookies at all: what any visitor or crawler gets. */
async function anonymous(path: string) {
  const context = await playwrightRequest.newContext({ baseURL: BASE, storageState: NO_SESSION });
  // Nothing but the answer to the cookie question: no session of any kind.
  expect((await context.storageState()).cookies.map((cookie) => cookie.name)).toEqual([
    "cookie-choice",
  ]);
  try {
    const response = await context.get(path, { maxRedirects: 0 });
    return { status: response.status(), headers: response.headers(), body: await response.text() };
  } finally {
    await context.dispose();
  }
}

/**
 * The address shows a visitor nothing: a real 404 (OI-26: the proxy's existence check, whose
 * cache may still answer 200 for up to 5 s after unpublishing), the not-found page, no work content,
 * never indexed and never stored by a shared cache.
 */
async function expectNotPublic(page: Page, path: string) {
  await expect.poll(async () => (await anonymous(path)).status, { timeout: 10_000 }).toBe(404);
  const visitor = await anonymous(path);
  expect(visitor.status, path).toBe(404);
  expect(visitor.body, path).toMatch(/<meta name="robots" content="noindex/);
  expect(visitor.headers["cache-control"], path).toContain("no-store");
  // No work markup, neither as HTML nor in the streamed React payload.
  expect(visitor.body, path).not.toMatch(
    /data-testid(?:=|\\?":\\?)"(?:work|chapter|collection|literary-text)\\?"/,
  );
  // What a signed-out reader's browser actually shows.
  const { visitor: reader, close } = await publicPage(page, path);
  await expect(reader.getByTestId("not-found"), path).toBeVisible();
  await expect(reader.getByTestId("literary-text"), path).toHaveCount(0);
  await close();
}

/** Opens a public page in a fresh, signed-out browser context and returns it. */
async function publicPage(page: Page, path: string) {
  const context = await page.context().browser()!.newContext({ storageState: NO_SESSION });
  expect((await context.cookies()).map((cookie) => cookie.name)).toEqual(["cookie-choice"]);
  const visitor = await context.newPage();
  const response = await visitor.goto(path);
  return { visitor, status: response?.status(), close: () => context.close() };
}

async function openEditor(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("[data-testid=save-status]:visible")).toHaveText(/^Saved at /);
}

async function typeAtEnd(page: Page, text: string) {
  await page.locator(".literary-editor-content:visible").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(text);
}

async function startWork(page: Page, work: typeof story, kind: string) {
  await page.goto("/admin/works/new");
  work.id = await createWork(page, { ...work, kind, lang: "ne" });
}

/** Publishes the current draft of a work (or chapter) from its preview page. */
async function publishFromPreview(page: Page, previewPath: string) {
  await page.goto(previewPath);
  await page.getByRole("button", { name: "Publish this version" }).click();
  await expect(page).toHaveURL(/\?published=1$/);
}

const workStatus = (slug: string) =>
  sql(
    `select status || ':' || coalesce(published_version, 0) from public.works where slug = ${quote(slug)}`,
  );

/* ── Setup ─────────────────────────────────────────────────────────────────────────────── */

test("sign in and write a story with verse", async ({ page, context }) => {
  await signInWithCode(page);
  await startWork(page, story, "story");
  await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
  await page.locator(".literary-editor-content:visible").click();
  await page.getByRole("button", { name: "Verse" }).click();
  await pastePlainText(page, PLACEHOLDER_VERSE_NE);
  await save(page);
  await expect(page.getByTestId("publication-status")).toHaveAttribute("data-status", "draft");
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });
});

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE });

  test("previews are private: no-store, noindex, and refused without a session", async ({
    page,
  }) => {
    const response = await page.goto(`/admin/works/${story.id}/preview`);
    expect(response?.status()).toBe(200);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    // Exactly, whitespace included (toHaveText would normalise it).
    expect(await page.getByTestId("preview").locator(".doc-verse").textContent()).toBe(
      PLACEHOLDER_VERSE_NE,
    );

    for (const path of [
      `/admin/works/${story.id}/preview`,
      `/admin/works/${story.id}/export`,
      "/admin/trash",
    ]) {
      const visitor = await anonymous(path);
      expect(visitor.status, path).toBe(303);
      expect(visitor.headers["location"], path).toMatch(/\/admin\/login$/);
      expect(visitor.body, path).not.toContain("नमुना पङ्क्ति");
    }
    // Unpublished: the public address does not exist.
    await expectNotPublic(page, `/ne/works/${story.slug}`);

    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(axe.violations.map((violation) => violation.id)).toEqual([]);
  });

  test("publishes the previewed version; readers see the verse exactly in /ne and /en", async ({
    page,
  }) => {
    await publishFromPreview(page, `/admin/works/${story.id}/preview`);
    await expect(page.getByTestId("publication-status")).toHaveAttribute(
      "data-status",
      "published",
    );
    expect(workStatus(story.slug)).toMatch(/^published:\d+$/);

    // Phase 4 R2: the home page and the story listing show it at once (catalogue tag),
    // linked, in its own language; the poem, still a draft, appears nowhere.
    for (const path of ["/en", "/ne", "/en/stories", "/ne/stories"]) {
      const listing = await anonymous(path);
      expect(listing.status, path).toBe(200);
      expect(listing.body, `${path} lists the story`).toContain(`/works/${story.slug}"`);
      expect(listing.body, `${path} hides the draft`).not.toContain(poem.slug);
    }
    {
      const { visitor, close } = await publicPage(page, "/en");
      // P7-4: "Recently published" shows the newest works as tiles.
      const row = visitor
        .getByTestId("home-recent")
        .getByTestId("work-tile")
        .filter({ hasText: story.title });
      await expect(row.getByRole("link", { name: story.title })).toHaveAttribute(
        "href",
        `/en/works/${story.slug}`,
      );
      await expect(row.locator('[lang="ne"]').first()).toBeVisible();
      await close();
    }

    for (const locale of ["ne", "en"]) {
      const { visitor, status, close } = await publicPage(page, `/${locale}/works/${story.slug}`);
      expect(status).toBe(200);
      await expect(visitor.getByTestId("work").getByRole("heading", { level: 1 })).toHaveText(
        story.title,
      );
      const text = visitor.getByTestId("literary-text");
      await expect(text).toHaveAttribute("lang", "ne");
      expect(await text.locator(".doc-verse").textContent()).toBe(PLACEHOLDER_VERSE_NE);
      const axe = await new AxeBuilder({ page: visitor })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      expect(axe.violations.map((violation) => violation.id)).toEqual([]);
      // Phase 4 R2: a centred reading column of comfortable width on every screen.
      for (const width of [320, 360, 768, 1280, 1920, 3440]) {
        await visitor.setViewportSize({ width, height: 900 });
        const column = await visitor.getByTestId("work").evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const viewport = document.documentElement.clientWidth;
          const style = getComputedStyle(element);
          return {
            content: rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
            left: rect.left,
            right: viewport - rect.right,
            overflow: document.documentElement.scrollWidth - viewport,
          };
        });
        expect(column.overflow, `overflow at ${width}`).toBeLessThanOrEqual(0);
        expect(column.content, `measure at ${width}`).toBeLessThanOrEqual(768); // 48rem
        expect(Math.abs(column.left - column.right), `centred at ${width}`).toBeLessThanOrEqual(1);
      }
      await close();
    }
  });

  test("draft edits stay private until republished; a stale preview cannot publish", async ({
    page,
    context,
  }) => {
    await openEditor(page, `/admin/works/${story.id}`);
    await page.locator(".literary-editor-content:visible").click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.keyboard.type("Placeholder first edit.");
    await save(page);
    await page.reload();
    await expect(page.getByTestId("publication-status")).toHaveAttribute("data-status", "changed");
    expect((await anonymous(`/ne/works/${story.slug}`)).body).not.toContain("first edit");

    // Preview in one tab, then change the draft in another before publishing.
    const preview = await context.newPage();
    await preview.goto(`/admin/works/${story.id}/preview`);
    await expect(preview.getByTestId("preview")).toContainText("Placeholder first edit.");
    await openEditor(page, `/admin/works/${story.id}`);
    await typeAtEnd(page, " Placeholder second edit.");
    await save(page);

    await preview.getByRole("button", { name: "Publish this version" }).click();
    // (Next.js adds its own empty role="alert" route announcer, so match the message.)
    await expect(
      preview.getByRole("alert").filter({ hasText: "The draft changed after this preview" }),
    ).toBeVisible();
    expect((await anonymous(`/ne/works/${story.slug}`)).body).not.toContain("first edit");

    // Previewing again shows the current draft, and publishing it works.
    await publishFromPreview(preview, `/admin/works/${story.id}/preview`);
    const body = (await anonymous(`/ne/works/${story.slug}`)).body;
    expect(body).toContain("Placeholder first edit. Placeholder second edit.");
    await preview.close();
  });

  test("chapters are public only when both they and the work are published", async ({ page }) => {
    const chapters: { slug: string; id: string }[] = [];
    for (const slug of ["chapter-one", "chapter-two"]) {
      await page.goto(`/admin/works/${story.id}`);
      await openTab(page, "Chapters");
      await expect(
        page.locator("form[data-ready]").filter({ hasText: "Add chapter" }),
      ).toBeVisible();
      await page.getByLabel("Chapter title").fill(`नमुना अध्याय ${slug} (placeholder)`);
      await page.getByLabel("Chapter web address").fill(slug);
      await page.getByRole("button", { name: "Add chapter" }).click();
      await expect(page).toHaveURL(/\/chapters\/[0-9a-f-]{36}$/);
      const id = new URL(page.url()).pathname.split("/").pop()!;
      chapters.push({ slug, id });
      // A fresh load, so the work page's editor is not kept (hidden) in the document.
      await page.goto(new URL(page.url()).pathname);
      await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
      await typeAtEnd(page, `Placeholder text of ${slug}.`);
      await save(page);
    }
    const [one, two] = chapters as [{ slug: string; id: string }, { slug: string; id: string }];
    const chapterPath = (slug: string) => `/ne/works/${story.slug}/${slug}`;

    await expectNotPublic(page, chapterPath(one.slug));
    await publishFromPreview(page, `/admin/works/${story.id}/chapters/${one.id}/preview`);
    const published = await anonymous(chapterPath(one.slug));
    expect(published.status).toBe(200);
    expect(published.body).toContain("Placeholder text of chapter-one.");
    // The unpublished chapter: no page, and not listed on the work page.
    await expectNotPublic(page, chapterPath(two.slug));
    const workBody = (await anonymous(`/en/works/${story.slug}`)).body;
    expect(workBody).toContain("chapter-one");
    expect(workBody).not.toContain("chapter-two");

    // Unpublishing the work hides the work and every chapter.
    await page.goto(`/admin/works/${story.id}`);
    await openTab(page, "Details");
    await page.getByRole("button", { name: "Unpublish" }).click();
    expect(await answer(page)).toContain("Unpublish this work?");
    await expect(page.getByTestId("publication-status")).toHaveAttribute("data-status", "draft");
    await expectNotPublic(page, `/ne/works/${story.slug}`);
    await expectNotPublic(page, chapterPath(one.slug));
    expect(sql(`select status from public.work_sections where id = ${quote(one.id)}`)).toBe(
      "published",
    );

    // Republish the work, publish chapter two, then reorder with the keyboard.
    await publishFromPreview(page, `/admin/works/${story.id}/preview`);
    await publishFromPreview(page, `/admin/works/${story.id}/chapters/${two.id}/preview`);
    await page.goto(`/admin/works/${story.id}`);
    await openTab(page, "Chapters");
    const down = page.getByRole("button", { name: /^Move “नमुना अध्याय chapter-one .*” down$/ });
    await down.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("chapter-row").first()).toContainText("chapter-two");
    expect(
      sql(
        `select string_agg(slug, ',' order by position) from public.work_sections where work_id = ${quote(story.id)}`,
      ),
    ).toBe("chapter-two,chapter-one");
    const { visitor, close } = await publicPage(page, `/ne/works/${story.slug}`);
    await expect(visitor.getByTestId("chapters").getByRole("link")).toHaveText([
      /chapter-two/,
      /chapter-one/,
    ]);
    // Phase 4 R3: the work page offers to continue where this browser stopped.
    await expect(visitor.getByTestId("resume")).toHaveCount(0);
    // A short window, so the chapter scrolls; stop near the end.
    await visitor.setViewportSize({ width: 360, height: 300 });
    await visitor.goto(`/ne/works/${story.slug}/chapter-one`);
    await expect(visitor.getByTestId("literary-text")).toBeVisible();
    await expect
      .poll(() =>
        visitor.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("resume:"))),
      )
      .toBe(true);
    await visitor.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect
      .poll(() =>
        visitor.evaluate(() => {
          const key = Object.keys(localStorage).find((k) => k.startsWith("resume:"))!;
          return (JSON.parse(localStorage.getItem(key)!) as { scroll: number }).scroll;
        }),
      )
      .toBeGreaterThan(0.9);
    await visitor.goto(`/ne/works/${story.slug}`);
    const resume = visitor.getByTestId("resume").getByRole("link");
    await expect(resume).toHaveAttribute("href", `/ne/works/${story.slug}/chapter-one`);
    await resume.click();
    await expect(visitor).toHaveURL(new RegExp(`/ne/works/${story.slug}/chapter-one$`));
    // The scroll position is restored, not just the chapter.
    await expect.poll(() => visitor.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await close();

    // A chapter in Trash disappears; restoring brings it back as an unpublished draft.
    await page.goto(`/admin/works/${story.id}/chapters/${two.id}`);
    await openTab(page, "Details");
    await page.getByRole("button", { name: "Move to Trash" }).click();
    await answer(page);
    await expect(page).toHaveURL(/chapterTrashed=1$/);
    await expectNotPublic(page, chapterPath(two.slug));
    await adminNav(page, "Trash").click();
    const entry = page.getByTestId("trash-entry").filter({ hasText: "chapter-two" });
    await entry.getByRole("button", { name: "Restore as draft" }).click();
    await expect(page.getByTestId("trash-entry").filter({ hasText: "chapter-two" })).toHaveCount(0);
    expect(sql(`select status from public.work_sections where id = ${quote(two.id)}`)).toBe(
      "draft",
    );
    await expectNotPublic(page, chapterPath(two.slug));
  });

  test("a series lists its published works in the chosen order", async ({ page }) => {
    await startWork(page, poem, "poem");
    await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
    await typeAtEnd(page, "Placeholder poem line.");
    await save(page);

    await page.goto("/admin/collections");
    await expect(page.locator("form[data-ready]").filter({ hasText: "Kind" })).toBeVisible();
    await page.getByLabel("Kind").selectOption("series");
    await page.getByLabel("Language").selectOption("ne");
    await page.getByLabel("Title").fill(series.title);
    await page.getByLabel("Web address").fill(series.slug);
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page).toHaveURL(/\/admin\/collections\/[0-9a-f-]{36}$/);
    series.id = new URL(page.url()).pathname.split("/").pop()!;

    for (const work of [story, poem]) {
      await page.getByLabel("Add a work").selectOption(work.id);
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await expect(page.getByTestId("entry").filter({ hasText: work.title })).toHaveCount(1);
    }
    await expectNotPublic(page, `/ne/collections/${series.slug}`);
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByTestId("publication-status")).toHaveAttribute(
      "data-status",
      "published",
    );

    // The poem is still a draft: the series does not show it.
    let body = (await anonymous(`/ne/collections/${series.slug}`)).body;
    expect(body).toContain(story.slug);
    expect(body).not.toContain(poem.slug);

    // Publishing the poem refreshes the series page.
    await publishFromPreview(page, `/admin/works/${poem.id}/preview`);
    body = (await anonymous(`/ne/collections/${series.slug}`)).body;
    expect(body.indexOf(story.slug)).toBeLessThan(body.indexOf(poem.slug));

    await page.goto(`/admin/collections/${series.id}`);
    await page.getByRole("button", { name: `Move “${poem.title}” up` }).click();
    await expect(page.getByTestId("entry").first()).toContainText(poem.title);
    body = (await anonymous(`/ne/collections/${series.slug}`)).body;
    expect(body.indexOf(poem.slug)).toBeLessThan(body.indexOf(story.slug));

    // Phase 4 R5: the published work has its own canonical address, structured data, and a
    // sitemap entry.
    const workHtml = (await anonymous(`/en/works/${story.slug}`)).body;
    expect(workHtml).toMatch(
      new RegExp(`<link rel="canonical" href="[^"]*/en/works/${story.slug}"`),
    );
    const ld = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(workHtml);
    expect(JSON.parse(ld![1]!)).toMatchObject({
      "@type": "ShortStory",
      name: story.title,
      inLanguage: "ne",
      numberOfChapters: 1,
    });
    const sitemap = (await anonymous("/sitemap.xml")).body;
    expect(sitemap).toContain(`/ne/works/${story.slug}</loc>`);

    // Phase 4 R3: each work links to its neighbours in the series, in the series' order.
    const poemNav = await publicPage(page, `/en/works/${poem.slug}`);
    const nav = poemNav.visitor.getByTestId("collection-nav");
    await expect(nav.getByRole("link", { name: /^Next/ })).toHaveAttribute(
      "href",
      `/en/works/${story.slug}`,
    );
    await expect(nav.getByRole("link", { name: /^Previous/ })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: `All works in ${series.title}` })).toHaveAttribute(
      "href",
      `/en/collections/${series.slug}`,
    );
    await poemNav.close();
    const storyBody = (await anonymous(`/en/works/${story.slug}`)).body;
    expect(storyBody).toContain(`href="/en/works/${poem.slug}"`);

    // Phase 4 R2: collection pages are wide listings, without horizontal overflow.
    const { visitor, close } = await publicPage(page, `/en/collections/${series.slug}`);
    for (const width of [360, 1920]) {
      await visitor.setViewportSize({ width, height: 900 });
      const box = await visitor.getByTestId("collection").evaluate((element) => ({
        width: element.getBoundingClientRect().width,
        viewport: document.documentElement.clientWidth,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      expect(box.overflow, `overflow at ${width}`).toBeLessThanOrEqual(0);
      expect(box.width, `width at ${width}`).toBeGreaterThanOrEqual(box.viewport - 1);
    }
    await close();
  });

  test("essay notes sit in the margin on wide screens and stay one accessible list", async ({
    page,
  }) => {
    await startWork(page, essay, "essay");
    await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
    await typeAtEnd(page, "Placeholder essay paragraph with a note.");
    await page.locator(".editor-menu summary", { hasText: "More" }).click();
    await page.getByRole("button", { name: "Footnote", exact: true }).click();
    await page.getByLabel("Footnote text").fill("Placeholder note one.");
    await page.getByRole("button", { name: "Insert footnote" }).click();
    await save(page);
    await publishFromPreview(page, `/admin/works/${essay.id}/preview`);

    const { visitor, close } = await publicPage(page, `/en/works/${essay.slug}`);
    const text = visitor.getByTestId("literary-text");
    const sidenote = text.locator(".doc-sidenote");
    await expect(sidenote).toHaveAttribute("aria-hidden", "true");

    // 1600 px: the note is in the right margin, outside the reading column, without overflow.
    await visitor.setViewportSize({ width: 1600, height: 900 });
    await expect(sidenote).toBeVisible();
    await expect(sidenote).toContainText("Placeholder note one.");
    const placed = await visitor.evaluate(() => {
      const note = document.querySelector(".doc-sidenote")!.getBoundingClientRect();
      const column = document.querySelector("[data-testid=literary-text]")!.getBoundingClientRect();
      const viewport = document.documentElement.clientWidth;
      return {
        outside: note.left >= column.right - 1,
        inView: note.right <= viewport,
        overflow: Math.max(0, document.documentElement.scrollWidth - viewport),
      };
    });
    expect(placed).toEqual({ outside: true, inView: true, overflow: 0 });
    mkdirSync(SHOTS, { recursive: true });
    await visitor.screenshot({ path: `${SHOTS}/essay-1600.png`, fullPage: true });

    // 1280 px and phones: no margin copy; the reference jumps to the notes list and back.
    for (const width of [1280, 390]) {
      await visitor.setViewportSize({ width, height: 800 });
      await expect(sidenote).toBeHidden();
      // The essay is in Nepali, so its note numbers use Devanagari digits (by design).
      const reference = text.getByRole("link", { name: "Note १", exact: true });
      // A real target: visible, with at least 24 px of clickable area around the small number.
      // (elementFromPoint sees only the viewport: bring the reference into view first; after
      // the resize the scroll position depends on the length of the whole page.)
      await reference.scrollIntoViewIfNeeded();
      const target = await reference.evaluate((element) => {
        const r = element.getBoundingClientRect();
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        return [
          [-11, 0],
          [11, 0],
          [0, -11],
          [0, 11],
        ].every(([dx, dy]) => element.contains(document.elementFromPoint(x + dx!, y + dy!)));
      });
      expect(target, `24 px note target at ${width}`).toBe(true);
      await reference.click();
      await expect(visitor).toHaveURL(/#fn-1$/);
      await expect(visitor.locator("#fn-1")).toBeInViewport();
      await text.getByRole("link", { name: "Back to note १ in the text", exact: true }).click();
      await expect(visitor).toHaveURL(/#fnref-1$/);
    }
    // Screen readers meet the note once: in the notes list.
    const tree = await text.ariaSnapshot();
    expect(tree.match(/Placeholder note one\./g)).toHaveLength(1);
    const axe = await new AxeBuilder({ page: visitor })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(axe.violations.map((violation) => violation.id)).toEqual([]);
    await close();
  });

  test("screenshots of the placeholder pages for the owner's visual review", async ({
    page,
    browser,
  }) => {
    // Fabricated works on the local CI stack only; uploaded as the placeholder-screenshots artifact.
    mkdirSync(SHOTS, { recursive: true });
    const shots: [string, string, number][] = [
      ["home", "/en", 1920],
      ["home", "/ne", 390],
      ["poetry", "/en/poetry", 1920],
      ["series", `/en/collections/${series.slug}`, 1920],
      ["poem", `/ne/works/${poem.slug}`, 1280],
      ["poem", `/ne/works/${poem.slug}`, 390],
      ["story", `/ne/works/${story.slug}`, 1280],
      ["chapter", `/ne/works/${story.slug}/chapter-one`, 390],
    ];
    const { visitor, close } = await publicPage(page, "/en");
    for (const [name, path, width] of shots) {
      await visitor.setViewportSize({ width, height: 900 });
      await visitor.goto(path);
      await expect(visitor.locator("main")).toBeVisible();
      // Listings stream in after the static shell: capture them loaded, not the fallback.
      await expect(visitor.getByTestId("catalogue-loading")).toHaveCount(0);
      await expect(visitor.getByTestId("catalogue-unavailable")).toHaveCount(0);
      await visitor.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: true });
    }
    await visitor.setViewportSize({ width: 390, height: 800 });
    await visitor.goto("/ne");
    await expect(visitor.locator("header summary")).toHaveAttribute("data-ready", "");
    await visitor.locator("header summary").click();
    await visitor.screenshot({ path: `${SHOTS}/menu-open-390.png` });
    await close();

    // Phase 7 P7-0 (design-review workflow only): browsing and reading pages, both languages
    // and themes, mobile to ultrawide.
    await captureBaseline(browser, "home", "/ne", { measure: true });
    await captureBaseline(browser, "poetry", "/ne/poetry");
    await captureBaseline(browser, "stories", "/ne/stories");
    await captureBaseline(browser, "writings", "/ne/writings");
    await captureBaseline(browser, "series", `/ne/collections/${series.slug}`);
    await captureBaseline(browser, "poem", `/ne/works/${poem.slug}`, { measure: true });
    await captureBaseline(browser, "story", `/ne/works/${story.slug}`);
    await captureBaseline(browser, "chapter", `/ne/works/${story.slug}/chapter-one`, {
      measure: true,
    });
    await captureBaseline(browser, "essay", `/en/works/${essay.slug}`, { measure: true });
  });

  test("reading pages stay within the V1 performance limits (Phase 4 R6)", async ({
    page,
  }, testInfo) => {
    // Fresh signed-out context per page (cold cache), mobile, Slow 4G and 4x CPU.
    // Measured here, not in the public suite: these pages need a real database (the public
    // suite's fake endpoint made the home page wait for a catalogue that never loads).
    for (const path of [
      "/ne",
      "/en",
      "/ne/poetry",
      "/en/stories",
      `/ne/works/${poem.slug}`,
      `/en/works/${poem.slug}`,
      `/ne/works/${story.slug}/chapter-one`,
      `/en/works/${essay.slug}`,
    ]) {
      const context = await page
        .context()
        .browser()!
        .newContext({ storageState: NO_SESSION, viewport: { width: 412, height: 823 } });
      const result = await measure(await context.newPage(), path);
      await context.close();
      process.stdout.write(`${describeMeasure(path, result)}
`);
      void testInfo.attach(`measure ${path}`, {
        body: JSON.stringify(result, null, 2),
        contentType: "application/json",
      });
      // Soft assertions: every page is measured and reported even when one exceeds a limit
      // (the test still fails). TBT is reported only: a diagnostic, not a V1 gate (owner).
      expect.soft(result.lcpMs, `${path} LCP`).toBeLessThanOrEqual(V1_LIMITS.lcpMs);
      expect.soft(result.cls, `${path} CLS`).toBeLessThanOrEqual(V1_LIMITS.cls);
      expect.soft(result.jsKb, `${path} initial JS`).toBeLessThanOrEqual(V1_LIMITS.jsKb);
      expect.soft(result.fontKb, `${path} fonts`).toBeLessThanOrEqual(fontLimitKb(path));
      // Home, listings and text pages never load the manga/PDF reader or pdf.js.
      expect.soft(result.lazyChunks, `${path} on-demand code`).toEqual([]);
    }
  });

  test("Trash unpublishes, restore returns a draft, permanent deletion removes only that work", async ({
    page,
  }) => {
    await page.goto(`/admin/works/${poem.id}`);
    await openTab(page, "Details");
    await page.getByRole("button", { name: "Move to Trash" }).click();
    await answer(page);
    await expect(page).toHaveURL(/\/admin\/trash$/);
    await expectNotPublic(page, `/ne/works/${poem.slug}`);
    expect((await anonymous(`/ne/collections/${series.slug}`)).body).not.toContain(poem.slug);
    for (const path of ["/en", "/en/poetry", `/en/works/${story.slug}`]) {
      expect((await anonymous(path)).body, `${path} drops the trashed poem`).not.toContain(
        poem.slug,
      );
    }

    const entry = () => page.getByTestId("trash-entry").filter({ hasText: poem.slug });
    await entry().getByRole("button", { name: "Restore as draft" }).click();
    await expect(entry()).toHaveCount(0);
    expect(workStatus(poem.slug)).toMatch(/^draft:/);
    await expectNotPublic(page, `/ne/works/${poem.slug}`);

    await page.goto(`/admin/works/${poem.id}`);
    await openTab(page, "Details");
    await page.getByRole("button", { name: "Move to Trash" }).click();
    await answer(page);
    await expect(page).toHaveURL(/\/admin\/trash$/);
    const purge = entry().getByRole("button", { name: "Delete permanently" });
    await expect(purge).toBeDisabled();
    await entry()
      .getByLabel(/To delete permanently/)
      .fill("wrong-slug");
    await expect(purge).toBeDisabled();
    await entry()
      .getByLabel(/To delete permanently/)
      .fill(poem.slug);
    await purge.click();
    expect(await answer(page)).toContain("This cannot be undone.");
    // The entry (and its form) disappears once the deletion is done.
    await expect(entry()).toHaveCount(0);

    expect(sql(`select count(*) from public.works where slug = ${quote(poem.slug)}`)).toBe("0");
    expect(sql(`select count(*) from public.collections where id = ${quote(series.id)}`)).toBe("1");
    expect(
      sql(`select count(*) from public.collection_items where collection_id = ${quote(series.id)}`),
    ).toBe("1");
    expect(workStatus(story.slug)).toMatch(/^published:/);
    expect((await anonymous(`/ne/works/${story.slug}`)).status).toBe(200);
  });

  test("the export is a valid ZIP with the complete original documents", async ({ page }) => {
    const response = await page.request.get(`/admin/works/${story.id}/export`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("application/zip");
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.headers()["content-disposition"]).toMatch(
      new RegExp(`^attachment; filename="${story.slug}-\\d{8}\\.zip"$`),
    );
    const path = `test-results/${story.slug}.zip`;
    writeFileSync(path, await response.body());

    // Standard readers: Info-ZIP's unzip and Python's zipfile.
    const listing = execFileSync("unzip", ["-t", path], { encoding: "utf8" });
    expect(listing).toContain("No errors detected");
    const files = JSON.parse(
      execFileSync(
        "python3",
        [
          "-I",
          "-c",
          [
            "import sys, zipfile, json",
            "z = zipfile.ZipFile(sys.argv[1])",
            "assert z.testzip() is None",
            "print(json.dumps({n: z.read(n).decode('utf-8') for n in z.namelist()}))",
          ].join("\n"),
          path,
        ],
        { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
      ),
    ) as Record<string, string>;

    expect(Object.keys(files)).toEqual(
      expect.arrayContaining([
        "README.txt",
        "manifest.json",
        "draft/work.json",
        "draft/work.txt",
        "published/work.json",
        "published/work.txt",
      ]),
    );
    // Chapter folders are numbered by position (a restored chapter moves to the end).
    const chapterFile = (pattern: RegExp) => Object.keys(files).find((name) => pattern.test(name));
    expect(chapterFile(/^chapters\/\d{3}-chapter-two\/draft\.json$/)).toBeDefined();
    const chapterOne = chapterFile(/^chapters\/\d{3}-chapter-one\/published\.txt$/);
    expect(chapterOne).toBeDefined();
    // The JSON is the stored document exactly (compared as Postgres re-serialises it).
    const storedDraft = sql(
      `select d.doc::text from public.work_drafts d where d.work_id = ${quote(story.id)}`,
    );
    const exportedDraft = JSON.parse(files["draft/work.json"]!) as { doc: unknown };
    expect(
      sql(
        `select (${quote(JSON.stringify(exportedDraft.doc))}::jsonb = ${quote(storedDraft)}::jsonb)::text`,
      ),
    ).toBe("true");
    expect(files["published/work.txt"]).toContain(PLACEHOLDER_VERSE_NE);
    expect(files[chapterOne!]).toContain("Placeholder text of chapter-one.");
    const manifest = JSON.parse(files["manifest.json"]!) as { work: { slug: string } };
    expect(manifest.work.slug).toBe(story.slug);
  });

  test("publishing and deletion are recorded in the audit log", async ({ page }) => {
    const actions = sql(
      `select string_agg(distinct action, ',' order by action) from public.audit_log
       where created_at > now() - interval '30 minutes'`,
    ).split(",");
    expect(actions).toEqual(
      expect.arrayContaining([
        "work.created",
        "work.status",
        "work.republished",
        "work.deleted",
        "work.restored",
        "work.purged",
        "section.created",
        "section.status",
        "section.deleted",
        "section.restored",
        "collection.created",
        "collection.status",
        "collection.item_added",
      ]),
    );
    await page.goto("/admin");
    await expect(page.getByTestId("audit-log")).toContainText("Work deleted permanently");
  });
});
