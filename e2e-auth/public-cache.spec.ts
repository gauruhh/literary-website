import { existsSync, mkdirSync } from "node:fs";
import { expect, request as playwrightRequest, test, type Page } from "@playwright/test";
import { quote, signInWithCode, sql } from "./support";

/**
 * Public pages after publishing changes, with the caches deliberately warmed first (M4 live
 * check step 5, action 4, OI-31). Runs against the production build (`npm run start`).
 *
 * Visitors are plain requests: no session, no cookies and no cache headers. (A request with
 * `Cache-Control: no-cache` would bypass the server caches in `next dev` and hide exactly the
 * problem these tests look for.) Before every change, each affected page is requested twice so
 * that its result, including a "not found" result, is cached; after the change, every work
 * page and every collection page that shows it is checked in both interface languages.
 *
 * Particular attention to the reverse risk: published text must disappear from every page as
 * soon as it is unpublished or moved to Trash. Changes are made through the admin interface
 * (Server Actions), as an author makes them. All text is labelled placeholder (rule 1).
 */

const STORAGE = "test-results/public-cache-admin.json";
const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;
const run = Date.now();
const LOCALES = ["ne", "en"] as const;

const textV1 = `placeholder cache text one ${run}`;
const textV2 = `placeholder cache text two ${run}`;

const poem = { id: "", slug: `e2e-cache-poem-${run}`, title: `Placeholder cache poem ${run}` };
const other = { id: "", slug: `e2e-cache-other-${run}`, title: `Placeholder cache other ${run}` };
const series = { id: "", slug: `e2e-cache-series-${run}` };

const doc = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });

test.describe.configure({ mode: "serial" });

/* ── Visitors ─────────────────────────────────────────────────────────────────────────── */

/** A plain GET as any visitor: no cookies, no cache headers. */
async function visit(path: string) {
  const context = await playwrightRequest.newContext({
    baseURL: BASE,
    storageState: { cookies: [], origins: [] },
  });
  try {
    const response = await context.get(path, { maxRedirects: 0 });
    return { status: response.status(), body: await response.text() };
  } finally {
    await context.dispose();
  }
}

const workPaths = (slug: string) => LOCALES.map((locale) => `/${locale}/works/${slug}`);
const seriesPaths = () => LOCALES.map((locale) => `/${locale}/collections/${series.slug}`);

/** Requests each page twice, so that whatever it shows now is cached. */
async function warm(paths: string[]) {
  for (const path of paths) {
    await visit(path);
    await visit(path);
  }
}

async function expectWorkShows(text: string, hidden: string[] = []) {
  for (const path of workPaths(poem.slug)) {
    const page = await visit(path);
    expect(page.status, path).toBe(200);
    expect(page.body, path).toContain(text);
    for (const value of hidden)
      expect(page.body, `${path} must not show ${value}`).not.toContain(value);
  }
}

/** Nothing of the work reaches a visitor: not its title, not any of its texts. */
async function expectWorkHidden() {
  for (const path of workPaths(poem.slug)) {
    const page = await visit(path);
    // Not-found pages may still be sent with status 200 (OI-26); the content is what matters.
    expect([200, 404], path).toContain(page.status);
    expect(page.body, path).toMatch(/<meta name="robots" content="noindex/);
    for (const value of [poem.title, textV1, textV2]) {
      expect(page.body, `${path} must not show ${value}`).not.toContain(value);
    }
  }
}

/** The series pages list exactly these works, in this order (and nothing of the others). */
async function expectSeriesLists(works: (typeof poem)[]) {
  for (const path of seriesPaths()) {
    const page = await visit(path);
    expect(page.status, path).toBe(200);
    const positions = works.map((work) => page.body.indexOf(`/works/${work.slug}"`));
    for (const [i, position] of positions.entries()) {
      expect(position, `${path} lists ${works[i]!.slug}`).toBeGreaterThan(-1);
    }
    expect(positions, `${path} order`).toEqual([...positions].sort((a, b) => a - b));
    for (const work of [poem, other].filter((candidate) => !works.includes(candidate))) {
      expect(page.body, `${path} must not list ${work.slug}`).not.toContain(work.slug);
      expect(page.body, `${path} must not show ${work.title}`).not.toContain(work.title);
    }
  }
}

/* ── Author actions (through the admin interface) ─────────────────────────────────────── */

async function publish(page: Page, work: typeof poem) {
  await page.goto(`/admin/works/${work.id}/preview`);
  await page.getByRole("button", { name: "Publish this version" }).click();
  await expect(page).toHaveURL(/\?published=1$/);
}

const status = (work: typeof poem) =>
  sql(
    `select status || ':' || (deleted_at is null) from public.works where id = ${quote(work.id)}`,
  );

function seedWork(work: typeof poem, text: string) {
  work.id = sql(
    `with w as (insert into public.works (kind, slug, lang) values ('poem', ${quote(work.slug)}, 'en') returning id),
          d as (insert into public.work_drafts (work_id, title, doc) select id, ${quote(work.title)}, ${quote(doc(text))}::jsonb from w)
     select id from w`,
  );
}

/* ── Setup ─────────────────────────────────────────────────────────────────────────────── */

test("sign in once; a published series with one published work", async ({ page, context }) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await signInWithCode(page);
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });

  seedWork(poem, textV1);
  seedWork(other, `placeholder other text ${run}`);
  series.id = sql(
    `with c as (insert into public.collections (kind, slug, lang, title, status, published_at)
     values ('series', ${quote(series.slug)}, 'en', 'Placeholder cache series', 'published', now()) returning id)
     select id from c`,
  );
  sql(
    `insert into public.collection_items (collection_id, work_id, position)
     values (${quote(series.id)}, ${quote(poem.id)}, 1), (${quote(series.id)}, ${quote(other.id)}, 2)`,
  );
  await publish(page, other);
  expect(status(poem)).toBe("draft:true");
});

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE });
  test.beforeEach(({ page }) => {
    page.on("dialog", (dialog) => void dialog.accept());
  });

  test("a draft whose not-found page was cached becomes public after publishing", async ({
    page,
  }) => {
    await warm([...workPaths(poem.slug), ...seriesPaths()]);
    await expectWorkHidden();
    await expectSeriesLists([other]);

    await publish(page, poem);
    await expectWorkShows(textV1);
    await expectSeriesLists([poem, other]);
  });

  test("draft edits stay private; republishing replaces the published text", async ({ page }) => {
    await warm([...workPaths(poem.slug), ...seriesPaths()]);
    // A saved draft edit: the published snapshot is separate, so visitors keep seeing text one.
    sql(
      `update public.work_drafts set doc = ${quote(doc(textV2))}::jsonb, version = version + 1
       where work_id = ${quote(poem.id)}`,
    );
    await expectWorkShows(textV1, [textV2]);

    await publish(page, poem);
    await expectWorkShows(textV2, [textV1]);
    await expectSeriesLists([poem, other]);
  });

  test("unpublishing removes cached published pages at once (work and series)", async ({
    page,
  }) => {
    await warm([...workPaths(poem.slug), ...seriesPaths()]);
    await expectWorkShows(textV2);

    await page.goto(`/admin/works/${poem.id}`);
    await page.getByRole("button", { name: "Unpublish" }).click();
    await expect(page.getByTestId("publication-status")).toHaveAttribute("data-status", "draft");
    await expectWorkHidden();
    await expectSeriesLists([other]);
  });

  test("Trash removes a published work from its pages and from the series at once", async ({
    page,
  }) => {
    await publish(page, poem);
    await warm([...workPaths(poem.slug), ...seriesPaths()]);
    await expectWorkShows(textV2);
    await expectSeriesLists([poem, other]);

    await page.goto(`/admin/works/${poem.id}`);
    await page.getByRole("button", { name: "Move to Trash" }).click();
    await expect(page).toHaveURL(/\/admin\/trash$/);
    expect(status(poem)).toBe("draft:false");
    await expectWorkHidden();
    await expectSeriesLists([other]);
  });

  test("restoring returns an unpublished draft; only publishing makes it public again", async ({
    page,
  }) => {
    await warm([...workPaths(poem.slug), ...seriesPaths()]);
    await page.goto("/admin/trash");
    await page
      .getByTestId("trash-entry")
      .filter({ hasText: poem.slug })
      .getByRole("button", { name: "Restore as draft" })
      .click();
    await expect(page.getByTestId("trash-entry").filter({ hasText: poem.slug })).toHaveCount(0);
    expect(status(poem)).toBe("draft:true");
    await expectWorkHidden();
    await expectSeriesLists([other]);

    await publish(page, poem);
    await expectWorkShows(textV2);
    await expectSeriesLists([poem, other]);
  });

  test("a new order in the series reaches its cached public pages", async ({ page }) => {
    await warm(seriesPaths());
    await expectSeriesLists([poem, other]);

    await page.goto(`/admin/collections/${series.id}`);
    await expect(page.locator('[data-testid="entries"][data-ready]')).toBeVisible();
    await page.getByRole("button", { name: `Move “${other.title}” up` }).click();
    await expect
      .poll(() =>
        sql(
          `select string_agg(work_id::text, ',' order by position) from public.collection_items
           where collection_id = ${quote(series.id)}`,
        ),
      )
      .toBe(`${other.id},${poem.id}`);
    await expectSeriesLists([other, poem]);
  });
});
