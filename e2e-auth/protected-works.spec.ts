import AxeBuilder from "@axe-core/playwright";
import { expect, request as playwrightRequest, test, type Page } from "@playwright/test";
import {
  answer,
  env,
  openTab,
  passwordToken,
  publishableKey,
  quote,
  signInWithCode,
  sql,
  supabaseUrl,
} from "./support";
import { freshLoadInFirefox } from "./firefox-fresh-load";
import { captureBaseline } from "./design-baseline";

/*
 * Phase 5 C7: protected works, end to end against the LOCAL stack. The administrator publishes
 * a fabricated placeholder poem and protects it with a key through the admin panel; visitors
 * (plain requests, no session) see only its catalogue entry; the seeded test reader signs in,
 * is refused a wrong key, unlocks it with the right one and reads it on a private page; the
 * administrator revokes that reader (who can unlock again with the same key, by design),
 * changes the key (which ends access), and finally makes the work public again.
 *
 * The keys below are fabricated test values for a throwaway local database, nothing else.
 */

test.describe.configure({ mode: "serial" });

const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;
const run = Date.now();
const work = {
  id: "",
  slug: `e2e-protected-${run}`,
  title: `Placeholder protected poem ${run}`,
  excerpt: `Placeholder description of the protected poem ${run} (fabricated).`,
  text: `placeholder protected text ${run} (fabricated)`,
};
const KEY = "Kq7-river-lamp-42";
const NEW_KEY = "Zt9-stone-bell-88";

const doc = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });

async function visitorGet(path: string) {
  const visitor = await playwrightRequest.newContext({ baseURL: BASE });
  const response = await visitor.get(path);
  const result = { status: response.status(), html: await response.text() };
  await visitor.dispose();
  return result;
}

async function axe(page: Page) {
  await freshLoadInFirefox(page); // workaround for findings 7 and 13, not a fix
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  await freshLoadInFirefox(page);
}

async function fillKeys(page: Page, scope: string, key: string) {
  const form = page.getByTestId(scope);
  await form.getByTestId("key").fill(key);
  await form.getByTestId("key-again").fill(key);
}

async function enterKey(page: Page, key: string) {
  const form = page.locator("form[data-ready][data-testid=key-form]");
  await expect(form).toBeVisible();
  await form.getByTestId("key-input").fill(key);
  await form.getByTestId("key-submit").click();
}

const readingPath = () => new RegExp(`/(ne|en)/account/read/${work.slug}$`);

test.beforeAll(() => {
  work.id = sql(
    `with w as (insert into public.works (kind, slug, lang) values ('poem', ${quote(work.slug)}, 'en') returning id),
          d as (insert into public.work_drafts (work_id, title, doc)
                select id, ${quote(work.title)}, ${quote(doc(work.text))}::jsonb from w)
     select id from w`,
  );
  // The spec runs once per browser with the same test reader: start with an empty key-attempt
  // window, or the previous browser's limit test leaves the per-minute allowance used up
  // (LOCAL test database only).
  sql(`delete from private.rate_events
       where action = 'work_key'
         and user_id = (select id from auth.users where email = ${quote(env("E2E_READER_EMAIL"))})`);
});

test.afterAll(() => {
  // Leaves nothing protected behind, whatever happened above (grants end with the level).
  if (work.id) {
    sql(`update public.works set access_level = 'public' where id = ${quote(work.id)}`);
    sql(`delete from private.work_access_grants where work_id = ${quote(work.id)}`);
  }
});

test("protect, unlock, revoke, change the key and make public again", async ({ page, browser }) => {
  test.setTimeout(240_000);

  // The administrator writes the work's description (catalogue metadata, saved to the draft),
  // publishes the placeholder, then protects it with a key.
  await signInWithCode(page);
  await page.goto(`/admin/works/${work.id}`);
  await openTab(page, "Details");
  const description = page.getByTestId("work-description");
  await description.getByLabel("Description (optional)").fill(work.excerpt);
  await description.getByRole("button", { name: "Save description" }).click();
  await expect(description.getByRole("status")).toHaveText(
    "Description saved to the draft. Readers see it after the next Publish.",
  );
  expect(sql(`select excerpt from public.work_drafts where work_id = ${quote(work.id)}`)).toBe(
    work.excerpt,
  );
  await page.goto(`/admin/works/${work.id}/preview`);
  await page.getByRole("button", { name: "Publish this version" }).click();
  await expect(page).toHaveURL(/\?published=1$/);
  expect((await visitorGet(`/en/works/${work.slug}`)).html).toContain(work.text);

  await page.goto(`/admin/works/${work.id}`);
  await openTab(page, "Access");
  const panel = page.getByTestId("access-panel");
  await expect(panel).toHaveAttribute("data-level", "public");
  await panel.getByText("Make this work protected").click();
  // Live counts and rule messages; a Devanagari character counts 3 bytes.
  await page.getByTestId("protect-key").getByTestId("key").fill("अ");
  await expect(page.getByTestId("protect-key").getByTestId("key-counts")).toContainText(
    "1 characters (at least 12) · 3 of 72 bytes",
  );
  await expect(page.getByTestId("protect-key").getByTestId("key-problem")).toBeVisible();
  // The D10 acknowledgement is required for a work that has been public.
  await fillKeys(page, "protect-key", KEY);
  const protect = page.getByTestId("protect-form");
  await protect.getByRole("button", { name: "Make protected" }).click();
  await expect(protect.getByRole("alert")).toHaveText(
    "Confirm that copies made while the work was public cannot be recalled.",
  );
  await fillKeys(page, "protect-key", KEY);
  await protect.getByTestId("acknowledge").check();
  await protect.getByRole("button", { name: "Make protected" }).click();
  await expect(panel).toHaveAttribute("data-level", "protected");
  await expect(page.getByTestId("access-summary")).toContainText("0 readers have access");
  // The key is never stored in clear text or written to the audit log.
  expect(
    sql(`select count(*) from public.audit_log where meta::text like ${quote(`%${KEY}%`)}`),
  ).toBe("0");
  expect(
    sql(
      `select key_hash like '$2_$12$%' from private.work_access_keys where work_id = ${quote(work.id)}`,
    ),
  ).toBe("t");

  // Visitors: the landing page and the catalogue show only the approved information.
  const landing = await visitorGet(`/en/works/${work.slug}`);
  expect(landing.status).toBe(200);
  expect(landing.html).toContain('data-testid="protected-landing"');
  expect(landing.html).toContain(work.title);
  expect(landing.html).toContain(work.excerpt);
  expect(landing.html).toContain('"isAccessibleForFree":false');
  expect(landing.html).not.toContain(work.text);
  const home = await visitorGet("/en/poetry");
  expect(home.html).toContain(work.title);
  expect(home.html).not.toContain(work.text);
  // The Data API, as any client could call it without a session.
  const headers = { apikey: publishableKey() };
  const rows = await fetch(`${supabaseUrl()}/rest/v1/works?slug=eq.${work.slug}&select=id`, {
    headers,
  });
  expect(await rows.json()).toEqual([]);
  const listed = await fetch(
    `${supabaseUrl()}/rest/v1/rpc/catalogue_works?p_slugs=%7B${work.slug}%7D`,
    { headers },
  );
  const [entry] = (await listed.json()) as Record<string, unknown>[];
  expect(entry).toMatchObject({ title: work.title, access_level: "protected", opening_doc: null });
  expect(JSON.stringify(entry)).not.toContain(work.text);

  // The reader: sent to sign in, then asked for the key.
  const readerContext = await browser.newContext();
  const reader = await readerContext.newPage();
  await reader.goto(`/en/account/read/${work.slug}`);
  await expect(reader).toHaveURL(/\/en\/account\/sign-in\?next=/);
  const signIn = reader.locator("form[data-ready]");
  await signIn.locator('input[name="email"]').fill(env("E2E_READER_EMAIL"));
  await signIn.locator('input[name="password"]').fill(env("E2E_READER_PASSWORD"));
  await signIn.locator('button[type="submit"]').click();
  await expect(reader).toHaveURL(readingPath());
  await expect(reader.getByTestId("protected-locked")).toBeVisible();
  await expect(reader.locator("body")).not.toContainText(work.text);
  await axe(reader);
  // Phase 7 P7-0 (design-review workflow only): the landing for visitors, the key form for a
  // signed-in reader (before the key is entered: no text of the work is on either page).
  await captureBaseline(browser, "protected-landing", `/en/works/${work.slug}`);
  await captureBaseline(browser, "protected-key-form", new URL(reader.url()).pathname, {
    storageState: await readerContext.storageState(),
  });

  await enterKey(reader, KEY.toLowerCase());
  await expect(reader.getByTestId("key-message")).not.toBeEmpty();
  await expect(reader.getByTestId("key-input")).toHaveValue("");
  await enterKey(reader, KEY);
  await expect(reader.locator("body")).toContainText(work.text);
  await axe(reader);
  const response = await readerContext.request.get(new URL(reader.url()).pathname);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
  // The protected page is per reader: visitors still see only the landing page.
  expect((await visitorGet(`/en/works/${work.slug}`)).html).not.toContain(work.text);

  // The account page lists the work.
  await reader.goto("/en/account/protected-works");
  await expect(reader.getByTestId("my-protected-works")).toContainText(work.title);

  // The administrator revokes this reader; the same key lets them in again (documented).
  await page.reload();
  await expect(page.getByTestId("access-summary")).toContainText("1 reader has access");
  await page
    .getByTestId("access-grants")
    .getByTestId("revoke-grant-form")
    .getByRole("button", { name: "Revoke" })
    .click();
  await answer(page);
  await expect(page.getByTestId("access-summary")).toContainText("0 readers have access");
  await reader.goto(`/en/account/read/${work.slug}`);
  await expect(reader.getByTestId("protected-locked")).toBeVisible();
  await enterKey(reader, KEY);
  await expect(reader.locator("body")).toContainText(work.text);

  // A new key ends every grant; the old key no longer works.
  await fillKeys(page, "change-key", NEW_KEY);
  const change = page.getByTestId("change-key-form");
  await change.getByRole("button", { name: "Change the key" }).click();
  await expect(change.getByRole("status")).toContainText("The key was changed");
  await reader.goto(`/en/account/read/${work.slug}`);
  await expect(reader.getByTestId("protected-locked")).toBeVisible();
  await enterKey(reader, KEY);
  await expect(reader.getByTestId("key-message")).not.toBeEmpty();
  await expect(reader.locator("body")).not.toContainText(work.text);
  await readerContext.close();

  // Public again: everyone reads it; the changes are audited.
  await page.getByTestId("make-public-form").getByRole("button", { name: "Make public" }).click();
  await answer(page);
  await expect(panel).toHaveAttribute("data-level", "public");
  expect((await visitorGet(`/en/works/${work.slug}`)).html).toContain(work.text);
  expect(
    sql(`select string_agg(action, ',' order by created_at) from public.audit_log
         where entity_id = ${quote(work.id)} and action like 'work.access%'`),
  ).toBe(
    "work.access_level_changed,work.access_granted,work.access_grant_revoked,work.access_granted,work.access_key_set,work.access_level_changed",
  );
});

/*
 * The limits hold at the database boundary, over the Data API as any client could call it:
 * a client-requested rollback cannot undo a counted attempt, a GET (read-only) call cannot
 * compare a key at all, and concurrent attempts are serialised and counted exactly.
 */
test("key attempts are limited and counted at the database boundary", async () => {
  test.setTimeout(120_000);
  const reader = sql(`select id from auth.users where email = ${quote(env("E2E_READER_EMAIL"))}`);
  // Protected again with a known key, no grants, and a fresh per-minute window for the reader
  // (LOCAL test database only; the administrator's interface was exercised above).
  sql(`update public.works set access_level = 'protected' where id = ${quote(work.id)}`);
  sql(`update private.work_access_keys
       set key_hash = extensions.crypt(${quote(NEW_KEY)}, extensions.gen_salt('bf', 12)),
           key_version = key_version + 1, unlock_paused = false
       where work_id = ${quote(work.id)}`);
  sql(`delete from private.work_access_grants where work_id = ${quote(work.id)}`);
  sql(`delete from private.rate_events where user_id = ${quote(reader)} and action = 'work_key'`);
  const events = () =>
    Number(
      sql(`select count(*) from private.rate_events
           where user_id = ${quote(reader)} and action = 'work_key'`),
    );
  const failures = () =>
    Number(sql(`select count(*) from private.work_key_failures where work_id = ${quote(work.id)}`));
  const grants = () =>
    Number(
      sql(`select count(*) from private.work_access_grants where work_id = ${quote(work.id)}`),
    );

  const token = await passwordToken(env("E2E_READER_EMAIL"), env("E2E_READER_PASSWORD"));
  const rpc = `${supabaseUrl()}/rest/v1/rpc/redeem_work_key`;
  const headers = {
    apikey: publishableKey(),
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  const post = (key: string, extra: Record<string, string> = {}) =>
    fetch(rpc, {
      method: "POST",
      headers: { ...headers, ...extra },
      body: JSON.stringify({ p_work_id: work.id, p_key: key }),
    });

  // GET runs read-only: even the right key is never compared or granted.
  const get = await fetch(`${rpc}?p_work_id=${work.id}&p_key=${encodeURIComponent(NEW_KEY)}`, {
    headers,
  });
  expect(get.ok).toBe(false);
  expect(events()).toBe(0);
  expect(grants()).toBe(0);

  // A client asking for a rollback cannot undo a counted, failed attempt.
  const failuresBefore = failures();
  const rolledBack = await post("Wrong-key-1234", { Prefer: "tx=rollback" });
  if (rolledBack.ok) {
    expect(await rolledBack.json()).toBe("invalid");
    expect(events()).toBe(1);
    expect(failures()).toBe(failuresBefore + 1);
  } else {
    // Refused outright: nothing ran, nothing was compared.
    expect(events()).toBe(0);
  }
  const used = events();

  // Concurrent attempts: exactly the remaining allowance is answered; the rest are refused
  // before any comparison (HTTP 429), and every answered attempt is counted.
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) => post(`Wrong-key-${1000 + i}`)),
  );
  const answered = results.filter((response) => response.ok).length;
  expect(answered).toBe(5 - used);
  expect(results.filter((response) => response.status === 429)).toHaveLength(8 - answered);
  expect(events()).toBe(5);
  // At the limit even the right key is refused, and nothing is granted.
  expect((await post(NEW_KEY)).status).toBe(429);
  expect(grants()).toBe(0);
  expect(
    sql(`select count(*) from public.audit_log where meta::text like ${quote(`%${NEW_KEY}%`)}`),
  ).toBe("0");
});
