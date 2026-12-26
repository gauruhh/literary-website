import { existsSync, mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, request as playwrightRequest, test, type Page } from "@playwright/test";
import { describeMeasure, fontLimitKb, measure, V1_LIMITS } from "../e2e/support/performance";
import { answer, env, openTab, quote, signInWithCode, sql } from "./support";

/*
 * FR-22 basic search, end to end against the LOCAL stack (CI). The administrator publishes
 * fabricated placeholder works (a Nepali poem, an English story with a subtitle, a poem that is
 * then protected with a key) and a placeholder series; one more work stays an unpublished
 * draft. Visitors are plain requests (no session, no cookies).
 *
 * Checked: Nepali and English queries on both interface languages; a protected work is found by
 * its title and description only, never by a word of its text, which appears in no response;
 * unpublished and Trashed works are never found, and a withdrawn work disappears on the next
 * request; a reader with access gets exactly the visitor's results; the page without
 * JavaScript, Back, accessibility, reflow, headers, robots and sitemap; and the V1 performance
 * limits (Chromium). The key below is a fabricated test value for a throwaway local database.
 */

test.describe.configure({ mode: "serial" });

const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;
const run = String(Date.now());
const STORAGE = `test-results/search-admin-${run}.json`;
const KEY = "Wv3-search-reed-61";
/** The run number in Devanagari digits: queries typed that way must match ASCII digits. */
const runNe = run.replace(/[0-9]/g, (digit) => String.fromCharCode(0x0966 + Number(digit)));
const HIDDEN = `hiddenword${run}`;

type Fixture = {
  id: string;
  slug: string;
  kind: "poem" | "story";
  lang: "ne" | "en";
  title: string;
  subtitle?: string;
  excerpt?: string;
  text: string;
};

const nePoem: Fixture = {
  id: "",
  slug: `e2e-search-ne-${run}`,
  kind: "poem",
  lang: "ne",
  title: `प्लेसहोल्डर साँझ कविता ${run}`,
  excerpt: `नदीको किनारमा प्लेसहोल्डर परिचय ${run}`,
  text: `प्लेसहोल्डर पाठ ${run}`,
};
const enStory: Fixture = {
  id: "",
  slug: `e2e-search-en-${run}`,
  kind: "story",
  lang: "en",
  title: `Placeholder lantern story ${run}`,
  subtitle: `A placeholder subtitle about rivers ${run}`,
  text: `placeholder story text ${run}`,
};
const guarded: Fixture = {
  id: "",
  slug: `e2e-search-protected-${run}`,
  kind: "poem",
  lang: "en",
  title: `Placeholder guarded poem ${run}`,
  excerpt: `Placeholder guarded description ${run}`,
  text: `placeholder ${HIDDEN} text (fabricated)`,
};
const draft: Fixture = {
  id: "",
  slug: `e2e-search-draft-${run}`,
  kind: "poem",
  lang: "en",
  title: `Placeholder unpublished draft ${run}`,
  text: `placeholder draft text ${run}`,
};
const series = {
  slug: `e2e-search-series-${run}`,
  title: `Placeholder search series ${run}`,
  description: `Fabricated series description ${run}`,
};

const doc = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });

const nullable = (value?: string) => (value ? quote(value) : "null");

function seed(work: Fixture) {
  work.id = sql(
    `with w as (insert into public.works (kind, slug, lang)
                values (${quote(work.kind)}, ${quote(work.slug)}, ${quote(work.lang)}) returning id),
          d as (insert into public.work_drafts (work_id, title, subtitle, excerpt, doc)
                select id, ${quote(work.title)}, ${nullable(work.subtitle)}, ${nullable(work.excerpt)},
                       ${quote(doc(work.text))}::jsonb from w)
     select id from w`,
  );
}

/* ── Visitors ─────────────────────────────────────────────────────────────────────────── */

type Answer = { status: number; headers: Record<string, string>; html: string; ms: number };

async function get(path: string): Promise<Answer> {
  const visitor = await playwrightRequest.newContext({
    baseURL: BASE,
    storageState: { cookies: [], origins: [] },
  });
  try {
    const started = Date.now();
    const response = await visitor.get(path);
    const html = await response.text();
    return {
      status: response.status(),
      headers: response.headers(),
      html,
      ms: Date.now() - started,
    };
  } finally {
    await visitor.dispose();
  }
}

const searchPath = (locale: "ne" | "en", q: string) =>
  `/${locale}/search?q=${encodeURIComponent(q)}`;
const search = (locale: "ne" | "en", q: string) => get(searchPath(locale, q));

/** The work and collection addresses listed as results, in order. */
function results(html: string): string[] {
  const sections = [
    ...html.matchAll(/data-testid="search-(?:works|collections)"[\s\S]*?<\/ul>/g),
  ].map((match) => match[0]);
  return sections
    .flatMap((section) =>
      [...section.matchAll(/href="(\/(?:ne|en)\/(?:works|collections)\/[^"#?]+)"/g)].map(
        (match) => match[1]!,
      ),
    )
    .filter((href, index, all) => all.indexOf(href) === index);
}

function count(html: string): string {
  return /data-testid="search-count"[^>]*>([^<]*)</.exec(html)?.[1] ?? "";
}

const workHref = (locale: string, work: { slug: string }) => `/${locale}/works/${work.slug}`;

async function axe(page: Page) {
  const found = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(found.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

/* ── Setup ─────────────────────────────────────────────────────────────────────────────── */

test.afterAll(() => {
  // Leaves nothing protected behind (grants end with the level).
  if (guarded.id) {
    sql(`update public.works set access_level = 'public' where id = ${quote(guarded.id)}`);
    sql(`delete from private.work_access_grants where work_id = ${quote(guarded.id)}`);
  }
});

test("the administrator publishes placeholder works and protects one", async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  for (const work of [nePoem, enStory, guarded, draft]) seed(work);
  sql(
    `insert into public.collections (kind, slug, lang, title, description, status, published_at)
     values ('series', ${quote(series.slug)}, 'en', ${quote(series.title)},
             ${quote(series.description)}, 'published', now())`,
  );

  // Publishing through the admin interface expires the catalogue (and so the search index).
  await signInWithCode(page);
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });
  for (const work of [nePoem, enStory, guarded]) {
    await page.goto(`/admin/works/${work.id}/preview`);
    await page.getByRole("button", { name: "Publish this version" }).click();
    await expect(page).toHaveURL(/\?published=1$/);
  }

  await page.goto(`/admin/works/${guarded.id}`);
  await openTab(page, "Access");
  const panel = page.getByTestId("access-panel");
  await panel.getByText("Make this work protected").click();
  const keys = page.getByTestId("protect-key");
  await keys.getByTestId("key").fill(KEY);
  await keys.getByTestId("key-again").fill(KEY);
  const protect = page.getByTestId("protect-form");
  await protect.getByTestId("acknowledge").check();
  await protect.getByRole("button", { name: "Make protected" }).click();
  await expect(panel).toHaveAttribute("data-level", "protected");
});

/* ── Finding ───────────────────────────────────────────────────────────────────────────── */

test("Nepali and English queries find the right works in both interface languages", async () => {
  for (const locale of ["ne", "en"] as const) {
    // Nepali, typed with Devanagari digits (the title has ASCII digits).
    const nepali = await search(locale, `प्लेसहोल्डर ${runNe}`);
    expect(nepali.status).toBe(200);
    expect(results(nepali.html)).toEqual([workHref(locale, nePoem)]);
    // Its description, and a Nepali form word.
    expect(results((await search(locale, `नदीको ${run}`)).html)).toEqual([
      workHref(locale, nePoem),
    ]);
    expect(results((await search(locale, `कविता ${run}`)).html).sort()).toEqual(
      [workHref(locale, nePoem), workHref(locale, guarded)].sort(),
    );

    // English: title (any case), subtitle, form word, a quoted phrase.
    expect(results((await search(locale, `LANTERN ${run}`)).html)).toEqual([
      workHref(locale, enStory),
    ]);
    expect(results((await search(locale, `rivers ${run}`)).html)).toEqual([
      workHref(locale, enStory),
    ]);
    expect(results((await search(locale, `story ${run}`)).html)).toEqual([
      workHref(locale, enStory),
    ]);
    expect(results((await search(locale, `"lantern story" ${run}`)).html)).toEqual([
      workHref(locale, enStory),
    ]);
    expect(results((await search(locale, `"story lantern" ${run}`)).html)).toEqual([]);

    // The series, by its title and its description.
    const collection = `/${locale}/collections/${series.slug}`;
    expect(results((await search(locale, `search series ${run}`)).html)).toEqual([collection]);
    expect(results((await search(locale, `fabricated ${run}`)).html)).toEqual([collection]);
  }

  // A work in the other language is marked with its language.
  expect((await search("en", `प्लेसहोल्डर ${runNe}`)).html).toContain("In Nepali");
  expect((await search("ne", `lantern ${run}`)).html).toContain("अङ्ग्रेजीमा");

  // The count is a status message with the query as plain text.
  const english = await search("en", `lantern ${run}`);
  expect(count(english.html)).toBe(`1 result for “lantern ${run}”.`);
  expect(english.html).toMatch(/role="status"[^>]*data-testid="search-count"/);
  const markup = await search("en", `<b>${run}</b>`);
  expect(markup.html).not.toContain(`<b>${run}</b>`);
});

test("a protected work is found by its catalogue entry only, never by its text", async () => {
  for (const locale of ["ne", "en"] as const) {
    const byTitle = await search(locale, `guarded ${run}`);
    expect(results(byTitle.html)).toEqual([workHref(locale, guarded)]);
    expect(byTitle.html).toContain('data-testid="protected-badge"');
    expect(byTitle.html).toContain(guarded.excerpt);
    const byDescription = await search(locale, `"guarded description" ${run}`);
    expect(results(byDescription.html)).toEqual([workHref(locale, guarded)]);

    // A word of its text: no result.
    const byText = await search(locale, HIDDEN);
    expect(results(byText.html)).toEqual([]);
    expect(byText.html).not.toContain('data-testid="search-works"');

    // Every fixture at once: the text word is nowhere in the page or its React payload.
    const all = await search(locale, run);
    expect(results(all.html)).toContain(workHref(locale, guarded));
    expect(all.html).not.toContain(HIDDEN);
    expect(byTitle.html).not.toContain(HIDDEN);
  }
});

test("a reader with access to the protected work gets exactly a visitor's results", async ({
  browser,
}) => {
  sql(
    `insert into private.work_access_grants (user_id, work_id, key_version)
     select u.id, k.work_id, k.key_version from auth.users u, private.work_access_keys k
     where u.email = ${quote(env("E2E_READER_EMAIL"))} and k.work_id = ${quote(guarded.id)}
     on conflict (user_id, work_id) do update set key_version = excluded.key_version`,
  );
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const reader = await context.newPage();
  await reader.goto("/en/account/sign-in");
  const form = reader.locator("form[data-ready]");
  await expect(form).toBeVisible();
  await form.locator('input[name="email"]').fill(env("E2E_READER_EMAIL"));
  await form.locator('input[name="password"]').fill(env("E2E_READER_PASSWORD"));
  await form.locator('button[type="submit"]').click();
  // The account page in the reader's own language preference.
  await expect(reader).toHaveURL(/\/(ne|en)\/account$/);
  // The grant is real: this reader can read the text.
  await reader.goto(`/en/account/read/${guarded.slug}`);
  await expect(reader.getByText(HIDDEN)).toBeVisible();

  for (const q of [`guarded ${run}`, HIDDEN, run]) {
    const asReader = await reader.request.get(searchPath("en", q));
    const readerHtml = await asReader.text();
    const visitor = await search("en", q);
    expect(results(readerHtml), q).toEqual(results(visitor.html));
    expect(count(readerHtml), q).toBe(count(visitor.html));
    // Search never links to the reading page or shows the text, even to a reader with access
    // (the query itself is echoed when it is the text word).
    expect(readerHtml, q).not.toContain(`/account/read/${guarded.slug}`);
    if (q !== HIDDEN) expect(readerHtml, q).not.toContain(HIDDEN);
  }
  await context.close();
});

/* ── The page ─────────────────────────────────────────────────────────────────────────── */

test("works without JavaScript; Back returns to the previous results", async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto("/en/search");
  // The page's own form (its round arrow is the submit button, E3).
  const form = page.getByTestId("search");
  const field = form.getByLabel("Search the works");
  await field.fill(`guarded ${run}`);
  await field.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/en/search\\?q=guarded(\\+|%20)${run}$`));
  await expect(page.getByTestId("search-count")).toHaveText(`1 result for “guarded ${run}”.`);
  await expect(page.getByRole("link", { name: guarded.title })).toBeVisible();

  await field.fill(`lantern ${run}`);
  // The round arrow (E3, SEARCH-03) is the form's submit button, named "Search".
  await form.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByTestId("search-count")).toHaveText(`1 result for “lantern ${run}”.`);

  await page.goBack();
  await expect(page.getByTestId("search-count")).toHaveText(`1 result for “guarded ${run}”.`);
  await expect(page).toHaveURL(new RegExp(`/en/search\\?q=guarded(\\+|%20)${run}$`));
  await context.close();
});

test("the header links to search; accessible in both languages and themes; reflows at 320 px", async ({
  page,
}) => {
  // The header's search pill (wide) or icon (phones) opens the page (E3, SEARCH-01 and -08).
  await page.goto("/en");
  await page.getByTestId("search-link").click();
  await expect(page).toHaveURL(/\/en\/search$/);
  // P7-4: the approved heading; the page title stays "Search".
  await expect(
    page.getByRole("heading", { level: 1, name: "Find something to read." }),
  ).toBeVisible();
  await expect(page).toHaveTitle(/^Search/);
  await expect(page.getByRole("search")).toBeVisible();

  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    for (const locale of ["ne", "en"] as const) {
      await page.goto(searchPath(locale, run));
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.waitForFunction(() => document.getAnimations().length === 0);
      await axe(page);
      // No result and too-short states too.
      await page.goto(searchPath(locale, HIDDEN));
      await axe(page);
    }
  }
  await page.goto(searchPath("en", "a"));
  await expect(page.getByText("Type at least two letters or digits.")).toBeVisible();

  // Narrow screens (P7-3): the search icon stays in the header, inside the window, named and
  // marked as the current page; nothing overflows.
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(searchPath("ne", run));
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const link = page.getByTestId("search-link");
  await expect(link).toBeVisible();
  await expect(link).toHaveAccessibleName("खोज");
  await expect(link).toHaveAttribute("aria-current", "page");
  const box = (await link.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  // 44 px (2.75rem); Firefox reports sub-pixel sizes such as 43.999996.
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
});

test("search pages are not cached or indexed, and are not in the sitemap", async () => {
  const answer = await search("en", `guarded ${run}`);
  expect(answer.headers["cache-control"]).toContain("no-store");
  expect(answer.headers["set-cookie"]).toBeUndefined();
  expect(answer.html).toMatch(/<meta name="robots" content="noindex, follow"/);
  expect(answer.html).toMatch(/<link rel="canonical" href="[^"]*\/en\/search"/);
  const sitemap = await get("/sitemap.xml");
  expect(sitemap.status).toBe(200);
  expect(sitemap.html).not.toMatch(/\/(ne|en)\/search/);
});

/* ── Withdrawn works ──────────────────────────────────────────────────────────────────── */

test("unpublished and Trashed works are never found, from the next request on", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  // Never published.
  expect(results((await search("en", `unpublished draft ${run}`)).html)).toEqual([]);
  expect((await search("en", run)).html).not.toContain(draft.slug);

  const context = await browser.newContext({ storageState: STORAGE });
  const page = await context.newPage();

  // Found (and so cached), then unpublished: gone on the next request.
  for (let i = 0; i < 2; i += 1) {
    expect(results((await search("en", `lantern ${run}`)).html)).toEqual([workHref("en", enStory)]);
  }
  await page.goto(`/admin/works/${enStory.id}`);
  await openTab(page, "Details");
  await page.getByRole("button", { name: "Unpublish" }).click();
  await answer(page);
  await expect(page.getByTestId("publication-status")).toHaveAttribute("data-status", "draft");
  for (const locale of ["ne", "en"] as const) {
    const after = await search(locale, `lantern ${run}`);
    expect(results(after.html)).toEqual([]);
    expect(after.html).not.toContain(enStory.slug);
  }

  // Found, then moved to Trash: gone on the next request.
  for (let i = 0; i < 2; i += 1) {
    expect(results((await search("ne", `प्लेसहोल्डर ${runNe}`)).html)).toEqual([
      workHref("ne", nePoem),
    ]);
  }
  await page.goto(`/admin/works/${nePoem.id}`);
  await openTab(page, "Details");
  await page.getByRole("button", { name: "Move to Trash" }).click();
  await answer(page);
  await expect(page).toHaveURL(/\/admin\/trash$/);
  for (const locale of ["ne", "en"] as const) {
    const after = await search(locale, `प्लेसहोल्डर ${runNe}`);
    expect(results(after.html)).toEqual([]);
    expect(after.html).not.toContain(nePoem.slug);
  }
  await context.close();
});

/* ── Performance (Chromium: the measurement uses the DevTools protocol) ───────────────── */

test("search pages stay within the V1 performance limits; server time is measured", async ({
  page,
  browserName,
}, testInfo) => {
  test.skip(browserName !== "chromium", "Lab measurement uses Chrome's DevTools protocol");

  // Server time, warm: the same search ten times, against a listing page read the same way.
  const timings = async (path: string) => {
    await get(path);
    const values: number[] = [];
    for (let i = 0; i < 10; i += 1) values.push((await get(path)).ms);
    return values.sort((a, b) => a - b)[5]!;
  };
  const searchMs = await timings(searchPath("en", `guarded ${run}`));
  const listingMs = await timings("/en/poetry");
  process.stdout.write(
    `[measure] server response (median of 10, warm): search ${searchMs} ms, /en/poetry ${listingMs} ms\n`,
  );
  expect(searchMs).toBeLessThan(2_000);

  for (const path of [searchPath("ne", run), searchPath("en", `guarded ${run}`)]) {
    const context = await page
      .context()
      .browser()!
      .newContext({
        storageState: { cookies: [], origins: [] },
        viewport: { width: 412, height: 823 },
      });
    const result = await measure(await context.newPage(), path);
    await context.close();
    process.stdout.write(`${describeMeasure(path, result)}\n`);
    void testInfo.attach(`measure ${path}`, {
      body: JSON.stringify(result, null, 2),
      contentType: "application/json",
    });
    expect.soft(result.lcpMs, `${path} LCP`).toBeLessThanOrEqual(V1_LIMITS.lcpMs);
    expect.soft(result.cls, `${path} CLS`).toBeLessThanOrEqual(V1_LIMITS.cls);
    expect.soft(result.jsKb, `${path} initial JS`).toBeLessThanOrEqual(V1_LIMITS.jsKb);
    expect.soft(result.fontKb, `${path} fonts`).toBeLessThanOrEqual(fontLimitKb(path));
    expect.soft(result.lazyChunks, `${path} on-demand code`).toEqual([]);
  }
});
