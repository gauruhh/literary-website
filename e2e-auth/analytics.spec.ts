import { existsSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  request as playwrightRequest,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { env, openTab, publishableKey, quote, signInWithCode, sql, supabaseUrl } from "./support";

/*
 * Phase 6 visitor analytics, end to end against the LOCAL stack (CI). The administrator
 * publishes fabricated placeholder works (a long text, a short one, one then protected with a
 * key) and a placeholder series exists. Simulated visitors are browser contexts told apart by
 * the test-only address header (ANALYTICS_CLIENT_IP_HEADER=x-test-client-ip in CI; the
 * addresses are documentation addresses, RFC 5737). Counts are read from the local database.
 *
 * Checked: one view after load and one estimated read when the end of the text comes into
 * view; visitor-days per visitor and day; the referring host only; nothing with GPC, DNT,
 * without JavaScript, for bots, for the administrator or on admin pages; no cookie, no
 * third-party request, a 1 KB-bounded body with no address, query or account; protected works:
 * landing views count, reads and text views only with a current grant (browser, direct POST to
 * /v, direct RPC with the publishable key, after revocation). The key below is a fabricated test
 * value for a throwaway local database.
 */

test.describe.configure({ mode: "serial" });

const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;
const run = String(Date.now());
const STORAGE = `test-results/analytics-admin-${run}.json`;
const KEY = "Wv3-analytics-fern-47";
const IP_HEADER = "x-test-client-ip";
// A different documentation block (RFC 5737) per browser, so the three projects never share a
// simulated visitor.
const BLOCKS: Record<string, string> = {
  chromium: "192.0.2",
  webkit: "198.51.100",
  firefox: "203.0.113",
};
const address = (n: number) => `${BLOCKS[test.info().project.name] ?? "192.0.2"}.${n}`;

type Fixture = { id: string; slug: string; title: string; paragraphs: number };
const long: Fixture = {
  id: "",
  slug: `e2e-analytics-long-${run}`,
  title: `Placeholder long analytics text ${run}`,
  paragraphs: 80,
};
const short: Fixture = {
  id: "",
  slug: `e2e-analytics-short-${run}`,
  title: `Placeholder short analytics text ${run}`,
  paragraphs: 1,
};
const guarded: Fixture = {
  id: "",
  slug: `e2e-analytics-protected-${run}`,
  title: `Placeholder protected analytics text ${run}`,
  paragraphs: 3,
};
const accuracy: Fixture = {
  id: "",
  slug: `e2e-analytics-accuracy-${run}`,
  title: `Placeholder accuracy text ${run}`,
  paragraphs: 2,
};
const series = { id: "", slug: `e2e-analytics-series-${run}` };

const doc = (paragraphs: number) =>
  JSON.stringify({
    type: "doc",
    content: Array.from({ length: paragraphs }, (_, i) => ({
      type: "paragraph",
      content: [{ type: "text", text: `Placeholder analytics paragraph ${i + 1} (fabricated).` }],
    })),
  });

function seed(work: Fixture) {
  work.id = sql(
    `with w as (insert into public.works (kind, slug, lang)
                values ('poem', ${quote(work.slug)}, 'en') returning id),
          d as (insert into public.work_drafts (work_id, title, doc)
                select id, ${quote(work.title)}, ${quote(doc(work.paragraphs))}::jsonb from w)
     select id from w`,
  );
}

/** Totals for one work over all days and page kinds (the works are new each run). */
function stats(workId: string, kind?: string) {
  const [views = 0, visitorDays = 0, reads = 0] = sql(
    `select coalesce(sum(views), 0) || ',' || coalesce(sum(visitor_days), 0) || ',' || coalesce(sum(reads), 0)
     from private.analytics_daily where work_id = ${quote(workId)}
     ${kind ? `and page_kind = ${quote(kind)}` : ""}`,
  )
    .split(",")
    .map(Number);
  return { views, visitorDays, reads };
}

const collectionViews = () =>
  Number(
    sql(
      `select coalesce(sum(views), 0) from private.analytics_daily where collection_id = ${quote(series.id)}`,
    ),
  );

const referrerViews = (host: string) =>
  Number(
    sql(
      `select coalesce(sum(views), 0) from private.analytics_referrers_daily
       where host = ${quote(host)} and day = private.analytics_today()`,
    ),
  );

async function visitorContext(
  browser: Browser,
  n: number,
  options: Parameters<Browser["newContext"]>[0] = {},
): Promise<BrowserContext> {
  return browser.newContext({
    storageState: AGREED,
    ...options,
    extraHTTPHeaders: { [IP_HEADER]: address(n), ...options.extraHTTPHeaders },
  });
}

/** The visitor agreed to be counted (owner, decision 9, 2026-12-28): without it nothing is sent. */
const AGREED = {
  cookies: [
    {
      name: "cookie-choice",
      value: "all",
      domain: "127.0.0.1",
      path: "/",
      expires: Math.floor(Date.now() / 1000) + 86_400,
      httpOnly: false,
      secure: false,
      sameSite: "Lax" as const,
    },
  ],
  origins: [],
};

/** Records the beacon requests a page sends. */
function beacons(page: Page): { body: string | null }[] {
  const sent: { body: string | null }[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/v") sent.push({ body: request.postData() });
  });
  return sent;
}

const browserAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

/** A direct POST to /v, outside any browser (as a script could send it). */
async function post(
  body: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: Record<string, string> }> {
  const context = await playwrightRequest.newContext({
    baseURL: BASE,
    storageState: { cookies: [], origins: [] },
  });
  try {
    const response = await context.post("/v", {
      data: typeof body === "string" ? body : JSON.stringify(body),
      headers: {
        "content-type": "text/plain;charset=UTF-8",
        origin: BASE,
        "sec-fetch-site": "same-origin",
        "user-agent": browserAgent,
        [IP_HEADER]: address(250),
        cookie: "cookie-choice=all",
        ...headers,
      },
    });
    return { status: response.status(), headers: response.headers() };
  } finally {
    await context.dispose();
  }
}

/* ── Setup ─────────────────────────────────────────────────────────────────────────────── */

test.afterAll(() => {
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
  for (const work of [long, short, guarded, accuracy]) seed(work);
  series.id = sql(
    `with c as (insert into public.collections (kind, slug, lang, title, status, published_at)
                values ('series', ${quote(series.slug)}, 'en', 'Placeholder analytics series',
                        'published', now()) returning id)
     select id from c`,
  );

  await signInWithCode(page);
  await context.addCookies(AGREED.cookies);
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });
  for (const work of [long, short, guarded, accuracy]) {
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

/* ── Counting ──────────────────────────────────────────────────────────────────────────── */

test("a view after load, and an estimated read only when the end of the text comes into view", async ({
  browser,
}) => {
  const context = await visitorContext(browser, 1);
  const page = await context.newPage();
  const sent = beacons(page);
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(BASE) && !url.startsWith("data:") && !url.startsWith("blob:"))
      outside.push(url);
  });

  await page.goto(`/en/works/${long.slug}`);
  await expect.poll(() => stats(long.id)).toEqual({ views: 1, visitorDays: 1, reads: 0 });

  // The end of the text: one estimated read, however often it comes into view.
  await page.getByTestId("reading-end").scrollIntoViewIfNeeded();
  await expect.poll(() => stats(long.id)).toEqual({ views: 1, visitorDays: 1, reads: 1 });
  await page.mouse.wheel(0, -5000);
  await page.getByTestId("reading-end").scrollIntoViewIfNeeded();

  // The same visitor again the same day: a second view, still one visitor-day and one read.
  await page.reload();
  await expect.poll(() => stats(long.id).views).toBe(2);
  await page.getByTestId("reading-end").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1_000);
  expect(stats(long.id)).toEqual({ views: 2, visitorDays: 1, reads: 1 });

  // What was sent: only kind, language, event and the work; nothing stored on the device.
  expect(sent.length).toBeGreaterThanOrEqual(3);
  for (const { body } of sent) {
    if (body === null) continue; // Some engines do not expose a beacon's body.
    expect(new TextEncoder().encode(body).byteLength).toBeLessThan(1024);
    const parsed = JSON.parse(body) as Record<string, string>;
    expect(Object.keys(parsed).every((key) => ["e", "k", "l", "w"].includes(key))).toBe(true);
    expect(parsed).toMatchObject({ k: "work", l: "en", w: long.id });
  }
  expect((await context.cookies()).map((cookie) => cookie.name)).toEqual(["cookie-choice"]);
  // The site's own reading features may use storage; analytics adds nothing there.
  const stored = await page.evaluate(() => [
    ...Object.keys(localStorage),
    ...Object.keys(sessionStorage),
  ]);
  expect(stored.filter((key) => /analytic|visit|beacon/i.test(key))).toEqual([]);
  expect(outside).toEqual([]);
  await context.close();
});

test("another visitor, from another site: a second visitor-day and the referring host only", async ({
  browser,
}) => {
  const host = `news-${run}.example.org`;
  const context = await visitorContext(browser, 2);
  const page = await context.newPage();
  await page.goto(`/en/works/${short.slug}`, { referer: `https://${host}/private/path?q=secret` });
  // The short text ends on screen: view and estimated read together.
  await expect.poll(() => stats(short.id)).toEqual({ views: 1, visitorDays: 1, reads: 1 });
  await expect.poll(() => referrerViews(host)).toBe(1);
  expect(
    sql(
      `select count(*) from private.analytics_referrers_daily where host like '%secret%' or host like '%/%'`,
    ),
  ).toBe("0");

  // Within the site, the referring host is not reported again; the collection page counts.
  await page.goto(`/en/collections/${series.slug}`);
  await expect.poll(collectionViews).toBe(1);
  expect(referrerViews(host)).toBe(1);
  await context.close();

  const other = await visitorContext(browser, 3);
  const second = await other.newPage();
  await second.goto(`/en/works/${long.slug}`);
  await expect.poll(() => stats(long.id)).toEqual({ views: 3, visitorDays: 2, reads: 1 });
  await other.close();
});

/* ── Not counted ───────────────────────────────────────────────────────────────────────── */

test("nothing before a choice, after a refusal or after taking the consent back", async ({
  browser,
}) => {
  const before = stats(short.id);
  const context = await visitorContext(browser, 15, { storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  const sent = beacons(page);
  await page.goto(`/en/works/${short.slug}`);
  await page.waitForTimeout(1_000);
  expect(sent).toEqual([]);
  // The server does not take the page's word for it either.
  const view = { e: "view", k: "work", l: "en", w: short.id };
  for (const cookie of ["", "cookie-choice=essential", "cookie-choice=yes"]) {
    expect((await post(view, { cookie })).status).toBe(204);
  }
  expect(stats(short.id)).toEqual(before);

  // Accepted: this very page is counted, from here on.
  const banner = page.getByTestId("cookie-banner");
  await banner.getByRole("button", { name: "Accept all" }).click();
  await expect(banner).toBeHidden();
  await expect.poll(() => stats(short.id).views).toBe(before.views + 1);

  // Taken back: nothing more, on this page or the next.
  await page.getByRole("contentinfo").getByRole("link", { name: "Cookie preferences" }).click();
  const dialog = page.getByTestId("cookie-preferences");
  await dialog.getByRole("switch").uncheck();
  await dialog.getByRole("button", { name: "Save preferences" }).click();
  await expect(dialog).toBeHidden();
  const until = sent.length;
  await page.reload();
  await page.waitForTimeout(1_000);
  expect(sent).toHaveLength(until);
  expect(stats(short.id).views).toBe(before.views + 1);
  await context.close();
});

test("nothing is sent or counted with GPC or DNT, without JavaScript, or for the administrator", async ({
  browser,
}) => {
  const before = stats(short.id);
  const silent: Page[] = [];
  const contexts: BrowserContext[] = [];

  const gpc = await visitorContext(browser, 10);
  await gpc.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { get: () => true }),
  );
  const dnt = await visitorContext(browser, 11);
  await dnt.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "doNotTrack", { get: () => "1" }),
  );
  const noScript = await visitorContext(browser, 12, { javaScriptEnabled: false });
  const admin = await visitorContext(browser, 13, { storageState: STORAGE });
  contexts.push(gpc, dnt, noScript, admin);

  const sentBy: Record<string, { body: string | null }[]> = {};
  for (const [name, context] of [
    ["gpc", gpc],
    ["dnt", dnt],
    ["noScript", noScript],
    ["admin", admin],
  ] as const) {
    const page = await context.newPage();
    sentBy[name] = beacons(page);
    await page.goto(`/en/works/${short.slug}`);
    await page.waitForLoadState("load");
    silent.push(page);
  }
  // The administrator's browser sends its beacon; the intake ignores it. Admin pages have none.
  // The short text ends on screen: a view and an estimated read, both sent (and both ignored).
  await expect.poll(() => sentBy.admin!.length).toBe(2);
  const adminSent = sentBy.admin!.length;
  const adminPage = silent[3]!;
  await adminPage.goto(`/admin/works/${short.id}`);
  await adminPage.waitForLoadState("load");
  await adminPage.waitForTimeout(1_000);
  expect(sentBy.admin!.length).toBe(adminSent);

  // A counted visitor afterwards shows that the intake was working meanwhile.
  const control = await visitorContext(browser, 14);
  contexts.push(control);
  await (await control.newPage()).goto(`/en/works/${short.slug}`);
  await expect.poll(() => stats(short.id).views).toBe(before.views + 1);
  await silent[0]!.waitForTimeout(1_000);
  expect(stats(short.id)).toEqual({
    views: before.views + 1,
    visitorDays: before.visitorDays + 1,
    reads: before.reads + 1,
  });
  expect(sentBy.gpc).toEqual([]);
  expect(sentBy.dnt).toEqual([]);
  expect(sentBy.noScript).toEqual([]);
  for (const context of contexts) await context.close();
});

test("direct requests: bots, other sites, privacy signals, invalid bodies; always 204 without a cookie", async () => {
  const before = stats(short.id);
  const view = { e: "view", k: "work", l: "en", w: short.id };
  for (const headers of <Record<string, string>[]>[
    { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
    { "user-agent": "curl/8.9.1" },
    { origin: "https://attacker.example", "sec-fetch-site": "cross-site" },
    { dnt: "1" },
    { "sec-gpc": "1" },
    { "sec-purpose": "prefetch" },
    { [IP_HEADER]: "" },
  ]) {
    const answer = await post(view, headers);
    expect(answer.status).toBe(204);
    expect(answer.headers["set-cookie"]).toBeUndefined();
    expect(answer.headers["cache-control"]).toContain("no-store");
  }
  for (const body of [
    "x".repeat(2_000),
    "not json",
    { ...view, q: "a search query" },
    { ...view, k: "admin" },
    { ...view, w: "a6000000-0000-4000-8000-00000000ffff" },
  ]) {
    expect((await post(body)).status).toBe(204);
  }
  // A well-formed direct request is counted (the endpoint is open; the cap bounds it).
  expect((await post(view)).status).toBe(204);
  expect(stats(short.id)).toEqual({
    views: before.views + 1,
    visitorDays: before.visitorDays + 1,
    reads: before.reads,
  });
  // GET is not an intake.
  const getter = await playwrightRequest.newContext({ baseURL: BASE });
  expect((await getter.get("/v")).status()).toBe(405);
  await getter.dispose();
});

/* ── Protected works (D3, A3) ──────────────────────────────────────────────────────────── */

test("protected work: landing views count; reads only with a current grant, never by direct request", async ({
  browser,
}) => {
  // A visitor sees the landing page: a view of the work, no read (no text, no end marker).
  const visitor = await visitorContext(browser, 20);
  const landing = await visitor.newPage();
  await landing.goto(`/en/works/${guarded.slug}`);
  await expect(landing.getByTestId("protected-landing")).toBeVisible();
  await expect
    .poll(() => stats(guarded.id, "work"))
    .toEqual({ views: 1, visitorDays: 1, reads: 0 });
  expect(await landing.getByTestId("reading-end").count()).toBe(0);
  await visitor.close();

  // Forged reads and text views: direct to /v without a session, and straight to the database
  // with the publishable key.
  for (const body of [
    { e: "read", k: "reading", l: "en", w: guarded.id },
    { e: "read", k: "work", l: "en", w: guarded.id },
    { e: "view", k: "reading", l: "en", w: guarded.id },
    { e: "view", k: "chapter", l: "en", w: guarded.id },
  ]) {
    expect((await post(body)).status).toBe(204);
  }
  for (const [event, kind] of [
    ["read", "reading"],
    ["view", "reading"],
  ]) {
    const response = await fetch(`${supabaseUrl()}/rest/v1/rpc/record_visit`, {
      method: "POST",
      headers: {
        apikey: publishableKey(),
        "content-type": "application/json",
      },
      body: JSON.stringify({
        p_prehash: "ab".repeat(32),
        p_event: event,
        p_page_kind: kind,
        p_locale: "en",
        p_work_id: guarded.id,
      }),
    });
    expect(response.ok).toBe(true);
  }
  expect(stats(guarded.id)).toEqual({ views: 1, visitorDays: 1, reads: 0 });

  // A reader with a current grant: the reading view and one estimated read.
  sql(
    `insert into private.work_access_grants (user_id, work_id, key_version)
     select u.id, k.work_id, k.key_version from auth.users u, private.work_access_keys k
     where u.email = ${quote(env("E2E_READER_EMAIL"))} and k.work_id = ${quote(guarded.id)}
     on conflict (user_id, work_id) do update set key_version = excluded.key_version`,
  );
  const context = await visitorContext(browser, 21);
  const reader = await context.newPage();
  await reader.goto("/en/account/sign-in");
  const form = reader.locator("form[data-ready]");
  await expect(form).toBeVisible();
  await form.locator('input[name="email"]').fill(env("E2E_READER_EMAIL"));
  await form.locator('input[name="password"]').fill(env("E2E_READER_PASSWORD"));
  await form.locator('button[type="submit"]').click();
  await expect(reader).toHaveURL(/\/(ne|en)\/account$/);
  await reader.goto(`/en/account/read/${guarded.slug}`);
  await expect(reader.getByTestId("work")).toBeVisible();
  await reader.getByTestId("reading-end").scrollIntoViewIfNeeded();
  await expect
    .poll(() => stats(guarded.id, "reading"))
    .toEqual({ views: 1, visitorDays: 1, reads: 1 });
  // No reader identity anywhere in analytics.
  const readerId = sql(`select id from auth.users where email = ${quote(env("E2E_READER_EMAIL"))}`);
  expect(
    sql(
      `select count(*) from private.analytics_daily a
       where a.work_id::text = ${quote(readerId)} or a.collection_id::text = ${quote(readerId)}`,
    ),
  ).toBe("0");

  // Direct requests with the reader's own session: counted while the grant is current, and
  // nothing more once it is revoked.
  const agent = await reader.evaluate(() => navigator.userAgent);
  const direct = () =>
    reader.request.post("/v", {
      data: JSON.stringify({ e: "view", k: "reading", l: "en", w: guarded.id }),
      headers: {
        "content-type": "text/plain;charset=UTF-8",
        origin: BASE,
        "sec-fetch-site": "same-origin",
        "user-agent": agent,
      },
    });
  expect((await direct()).status()).toBe(204);
  expect(stats(guarded.id, "reading")).toEqual({ views: 2, visitorDays: 1, reads: 1 });
  sql(`delete from private.work_access_grants where work_id = ${quote(guarded.id)}`);
  expect((await direct()).status()).toBe(204);
  expect(stats(guarded.id, "reading")).toEqual({ views: 2, visitorDays: 1, reads: 1 });
  await context.close();
});

/* ── Dashboard (administrator with MFA) ────────────────────────────────────────────────── */

test("the dashboard shows the aggregates as estimates, accessibly, and exports them", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "the admin dashboard is checked in Chromium");
  const context = await browser.newContext({ storageState: STORAGE });
  const page = await context.newPage();
  await page.goto("/admin/analytics?days=7&sort=views");
  await expect(page.getByTestId("analytics-tiles")).toBeVisible();
  await expect(page.getByTestId("analytics-note")).toContainText("estimates");
  await expect(page.getByTestId("analytics-tiles")).toContainText("Visitor-days");
  await expect(page.getByTestId("analytics-tiles")).toContainText("Estimated reads");
  // A1: no figure is labelled as (unique) visitors.
  await expect(page.locator("dt", { hasText: /visitors/i })).toHaveCount(0);
  await expect(page.getByTestId("analytics-expiry-warning")).toHaveCount(0);

  // The long work's row: 3 views, 2 visitor-days, 1 estimated read (counted above).
  const row = page
    .getByTestId("analytics-works")
    .getByRole("row", { name: new RegExp(long.title) });
  await expect(row.getByRole("cell")).toHaveText([/^Poem · English$/, "3", "2", "1", "–"]);
  await expect(page.getByTestId("analytics-referrers")).toContainText(`news-${run}.example.org`);
  await expect(page.getByTestId("chart-views")).toBeVisible();

  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const found = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(found.violations.map((v) => `${scheme} ${v.id}: ${v.nodes.length}`)).toEqual([]);
  }
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // Keyboard: the period links and a chart's table are reachable.
  await page.getByRole("link", { name: "30 days" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/days=30/);
  await page.getByText("Page views: table").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("chart-views").getByRole("table")).toBeVisible();

  // The work's own page.
  await page.goto(`/admin/analytics/works/${long.id}?days=7`);
  await expect(page.getByTestId("work-tiles")).toContainText("Estimated reads");
  await expect(page.getByTestId("chart-work-views")).toBeVisible();
  await page.goto(`/admin/works/${long.id}`);
  await expect(page.getByTestId("work-stats-panel")).toContainText("3 views");

  // CSV: aggregates only.
  const csv = await page.request.get("/admin/analytics/export?days=7");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const text = await csv.text();
  expect(text.split("\r\n")[0]).toBe("section,key,title,views,visitor_days,estimated_reads");
  expect(text).toContain(`work,${long.slug},`);
  expect(text).not.toMatch(/192\.0\.2\.|198\.51\.100\.|203\.0\.113\./);
  expect(text).not.toContain(env("E2E_READER_EMAIL"));

  // A visitor or reader cannot export or open it.
  const outsider = await playwrightRequest.newContext({ baseURL: BASE });
  const refused = await outsider.get("/admin/analytics/export?days=7", { maxRedirects: 0 });
  expect([303, 307, 403]).toContain(refused.status());
  await outsider.dispose();

  // A late salt (expiry did not run) is reported once, then deleted by opening the page.
  sql(
    `insert into private.analytics_salts (day) values (private.analytics_today() - 3) on conflict do nothing`,
  );
  await page.goto("/admin/analytics?days=7");
  await expect(page.getByTestId("analytics-expiry-warning")).toBeVisible();
  expect(
    sql(`select count(*) from private.analytics_salts where day < private.analytics_today() - 1`),
  ).toBe("0");
  await page.reload();
  await expect(page.getByTestId("analytics-expiry-warning")).toHaveCount(0);
  await context.close();
});

/* ── Accuracy and measurements (A5, A7; Chromium) ──────────────────────────────────────── */

// The simulated visitors of the accuracy run: benchmark addresses (RFC 2544) and a marked
// agent, searched for afterwards in every log of the run (ST-16 log review, CI step).
const ACCURACY_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 AccuracyRunMarker/1";
const accuracyAddress = (i: number) => `198.18.${Math.floor(i / 250)}.${(i % 250) + 1}`;

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const p95 = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * 0.95))]!;

test("accuracy run: 200 simulated visitors are counted exactly; measurements", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "measured once, in Chromium");
  test.setTimeout(300_000);
  const timings: number[] = [];
  const send = async (
    i: number,
    body: Record<string, string>,
    headers: Record<string, string> = {},
  ) => {
    const started = performance.now();
    const answer = await post(body, {
      "user-agent": ACCURACY_AGENT,
      [IP_HEADER]: accuracyAddress(i),
      ...headers,
    });
    timings.push(performance.now() - started);
    expect(answer.status).toBe(204);
  };
  const view = { e: "view", k: "work", l: "en", w: accuracy.id };
  const read = { e: "read", k: "work", l: "en", w: accuracy.id };

  // The script: every visitor views the work; every third reads it (and sends the read twice);
  // every fifth comes back for a second view; bots and DNT requests on top.
  let expectedViews = 0;
  let expectedReads = 0;
  const visitors = Array.from({ length: 200 }, (_, i) => i);
  for (let start = 0; start < visitors.length; start += 10) {
    await Promise.all(
      visitors.slice(start, start + 10).map(async (i) => {
        await send(i, view);
        if (i % 3 === 0) {
          await send(i, read);
          await send(i, read);
        }
        if (i % 5 === 0) await send(i, view);
        if (i % 20 === 0)
          await send(i, view, { "user-agent": "Mozilla/5.0 (compatible; bingbot/2.0)" });
        if (i % 25 === 0) await send(i, view, { dnt: "1" });
      }),
    );
  }
  for (const i of visitors) {
    expectedViews += 1 + (i % 5 === 0 ? 1 : 0);
    expectedReads += i % 3 === 0 ? 1 : 0;
  }
  // Ten real browser visitors on top (the beacon itself, not only the intake).
  for (let i = 200; i < 210; i++) {
    const context = await browser.newContext({
      storageState: AGREED,
      userAgent: ACCURACY_AGENT,
      extraHTTPHeaders: { [IP_HEADER]: accuracyAddress(i) },
    });
    await (await context.newPage()).goto(`/en/works/${accuracy.slug}`);
    expectedViews += 1;
    expectedReads += 1; // A two-paragraph text ends on screen.
    await expect.poll(() => stats(accuracy.id).views).toBe(expectedViews);
    await context.close();
  }
  const expected = { views: expectedViews, visitorDays: 210, reads: expectedReads };

  // The beacon's own code: the script chunk(s) that contain it, raw and compressed (A7).
  const probe = await browser.newContext({ storageState: AGREED });
  const probePage = await probe.newPage();
  const scripts: Promise<Buffer>[] = [];
  probePage.on("response", (response) => {
    if (response.request().resourceType() === "script") scripts.push(response.body());
  });
  await probePage.goto(`/en/works/${accuracy.slug}`);
  await probePage.waitForLoadState("networkidle");
  const bodies = await Promise.all(scripts);
  const beaconChunks = bodies.filter(
    (body) => body.includes("readingend") && body.includes("sendBeacon"),
  );
  const allScripts = bodies.reduce((sum, body) => sum + gzipSync(body).byteLength, 0);
  console.warn(
    `[measure] beacon chunk(s): ${beaconChunks.length}, ${beaconChunks.map((b) => `${b.byteLength} B raw, ${gzipSync(b).byteLength} B gzip`).join("; ")}; all scripts on a work page ${Math.round(allScripts / 1024)} KB gzip`,
  );
  expect(beaconChunks.length).toBeGreaterThan(0);
  await probe.close();
  // The probe was a visitor too (a different simulated address is not set: no address header,
  // so the intake ignored it). Nothing to add to the expectations.
  await expect.poll(() => stats(accuracy.id)).toEqual(expected);

  // The dashboard shows the same numbers (expected exact; criterion ±2%).
  const admin = await browser.newContext({ storageState: STORAGE });
  const page = await admin.newPage();
  await page.goto(`/admin/analytics/works/${accuracy.id}?days=7`);
  const tile = (label: string) =>
    page
      .getByTestId("work-tiles")
      .locator("div", { has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }) })
      .locator("dd")
      .first();
  await expect(tile("Views")).toHaveText(expected.views.toLocaleString("en-GB"));
  await expect(tile("Visitor-days")).toHaveText(expected.visitorDays.toLocaleString("en-GB"));
  await expect(tile("Estimated reads")).toHaveText(expected.reads.toLocaleString("en-GB"));
  console.warn(
    `[measure] accuracy: expected views ${expected.views}, visitor-days ${expected.visitorDays}, estimated reads ${expected.reads}; database ${JSON.stringify(stats(accuracy.id))}`,
  );

  // /v as the server sees it, from the client (204 included).
  console.warn(
    `[measure] /v round trip over ${timings.length} requests: median ${median(timings).toFixed(1)} ms, p95 ${p95(timings).toFixed(1)} ms`,
  );

  // Dashboard response (12 months), warm, median of 5.
  const dashboard: number[] = [];
  for (let n = 0; n < 6; n++) {
    const started = performance.now();
    const response = await page.request.get("/admin/analytics?days=365");
    await response.text();
    if (n > 0) dashboard.push(performance.now() - started);
    expect(response.status()).toBe(200);
  }
  console.warn(
    `[measure] dashboard (12 months) server response: median ${median(dashboard).toFixed(0)} ms`,
  );
  await admin.close();

  // record_visit database time and table growth over 1,000 events by distinct visitors.
  const size = () =>
    Number(
      sql(`select sum(pg_total_relation_size(c.oid)) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'analytics\_%'`),
    );
  const before = size();
  const ms = Number(
    sql(`do $$
           declare started timestamptz := clock_timestamp();
           begin
             perform public.record_visit(encode(extensions.digest('accuracy-db-' || g, 'sha256'), 'hex'),
                                         'view', 'work', 'en', ${quote(accuracy.id)})
             from generate_series(1, 1000) g;
             perform set_config('analytics.measure', (extract(epoch from clock_timestamp() - started) * 1000)::text, false);
           end $$;
         select current_setting('analytics.measure')`)
      .split("\n")
      .pop(),
  );
  const growth = size() - before;
  console.warn(
    `[measure] record_visit: ${(ms / 1000).toFixed(2)} ms per event (1,000 new visitors, in the database); analytics tables grew ${Math.round(growth / 1024)} KB (identifiers included, which expire after 2 days)`,
  );
});
