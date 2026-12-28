import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  request as playwrightRequest,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { captureBaseline } from "./design-baseline";
import {
  emailLink,
  env,
  passwordToken,
  publishableKey,
  quote,
  signInWithCode,
  sql,
  supabaseUrl,
} from "./support";

/**
 * Phase 7 P7-6 B (owner, 2026-12-25): the whole way to a protected work, in both languages, on
 * the LOCAL stack with fabricated works, keys and addresses only.
 *
 * - AUTH-01: a new reader returns to the exact work or chapter after confirming, also when the
 *   email is opened in another browser and when the link was already used.
 * - AUTH-03: "Use a different email" keeps the name and address, clears the password, stores
 *   nothing, and gives every address the same answer.
 * - PROT-01: the key is hidden by default and on sending; a wrong key returns the focus; the
 *   chapter opens once unlocked; ended access is said only to the reader it concerns, never why.
 * - PROT-02, CHAPTER-09: nothing of the protected text, its chapter titles or its key reaches a
 *   reader without access, on any page, in either language.
 *
 * The page scans run in Chromium and WebKit; Firefox runs every other check here (its crash while
 * scanning account pages is finding 7, tested and reported by reader-account.spec.ts).
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;
const run = Date.now();
const SECRET = `zqprotectedsecret${run}`;
const CHAPTER = `Zqhidden chapter ${run}`;
const KEY = "Rw5-paper-kite-61";
const PASSWORD = `Placeholder${run % 1000}Aa`;
const guarded = { id: "", slug: `e2e-journey-${run}`, title: `Placeholder journey ${run}` };
const open = { id: "", slug: `e2e-open-${run}`, title: `Placeholder open work ${run}` };
const shelf = { id: "", slug: `e2e-journey-shelf-${run}`, title: `Placeholder shelf ${run}` };
let people = 0;
const newAddress = () => `e2e-journey-${run}-${(people += 1)}@example.com`;

const TEXT = {
  en: {
    ended: "Your previous access has ended. Enter the current access key to continue reading.",
    reasons: /key (was )?changed|revoked|removed|because/i,
  },
  ne: {
    ended: "तपाईंको अघिल्लो पहुँच समाप्त भएको छ। पढ्न जारी राख्न हालको पहुँच कुञ्जी प्रविष्ट गर्नुहोस्।",
    reasons: /बदलियो|हटाइ|रद्द/,
  },
} as const;
const LOCALES = ["en", "ne"] as const;

const doc = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });

function insertWork(item: typeof guarded, access: "public" | "protected", text: string) {
  item.id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, excerpt, published_doc, published_version, published_at, access_level)
                values ('story', 'published', ${quote(item.slug)}, 'en', ${quote(item.title)}, 'Placeholder description (fabricated).',
                        ${quote(doc(text))}::jsonb, 1, now() - interval '3 seconds', ${quote(access)})
                returning id),
          d as (insert into public.work_drafts (work_id, title) select id, ${quote(item.title)} from w)
     select id from w`,
  );
}

test.beforeAll(() => {
  insertWork(guarded, "protected", `Placeholder introduction ${SECRET} (fabricated).`);
  insertWork(open, "public", "Placeholder open text (fabricated).");
  sql(
    `insert into public.work_sections (work_id, position, slug, status, title, published_doc, published_at)
     select ${quote(guarded.id)}, n, 'c-' || n, 'published', ${quote(CHAPTER)} || ' ' || n, ${quote(doc(`Placeholder ${SECRET} (fabricated).`))}::jsonb, now()
     from generate_series(1, 2) n`,
  );
  setKey();
});

test.afterAll(() => {
  if (shelf.id) sql(`delete from public.collections where id = ${quote(shelf.id)}`);
  for (const item of [guarded, open]) {
    if (item.id) sql(`delete from public.works where id = ${quote(item.id)}`);
  }
  sql(`delete from auth.users where email like ${quote(`e2e-journey-${run}-%@example.com`)}`);
});

/** The work's key set anew, as the administrator's change does: every earlier grant ends. */
function setKey() {
  sql(
    `insert into private.work_access_keys (work_id, key_hash, key_version)
     values (${quote(guarded.id)}, extensions.crypt(${quote(KEY)}, extensions.gen_salt('bf', 12)), 1)
     on conflict (work_id) do update set key_version = private.work_access_keys.key_version + 1`,
  );
}

async function scan(page: Page) {
  if (test.info().project.name === "firefox") return;
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

const form = (page: Page) => page.locator("form[data-ready]").filter({ visible: true });
const at = (page: Page, address: string) =>
  expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe(address);
const field = (page: Page, name: string) => form(page).locator(`input[name="${name}"]`);

async function register(page: Page, email: string) {
  await field(page, "displayName").fill("Placeholder reader (fabricated)");
  await field(page, "email").fill(email);
  await field(page, "password").fill(PASSWORD);
  // Still ticked when an address is corrected.
  await field(page, "age").check();
  await form(page).locator('button[type="submit"]').click();
  await expect(page.getByTestId("entered-email")).toContainText(email);
}

async function enterKey(page: Page, key: string) {
  await form(page).getByTestId("key-input").fill(key);
  await form(page).getByTestId("key-submit").click();
}

/** A new confirmed reader, without access, in a context of their own. */
async function newReader(browser: Browser, locale: "en" | "ne", next: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`/${locale}/account/sign-up?next=${encodeURIComponent(next)}`);
  const email = newAddress();
  const since = Date.now();
  await register(page, email);
  const link = await emailLink(email, since, "signup");
  await page.goto(link);
  return { context, page, email, link };
}

/** Nothing of the protected text, its chapters or its key in a page as it is now. */
async function nothingLeaks(page: Page) {
  const html = await page.content();
  for (const secret of [SECRET, CHAPTER, KEY]) expect(html).not.toContain(secret);
}

test("set up: the catalogue knows the fabricated works", async ({ page }) => {
  // Saving a collection's details through the dashboard expires the cached catalogue, so the
  // listings below really include the protected work.
  shelf.id = sql(
    `with c as (insert into public.collections (kind, status, slug, lang, title, published_at)
                values ('collection', 'published', ${quote(shelf.slug)}, 'en', ${quote(shelf.title)}, now()) returning id)
     select id from c`,
  );
  sql(
    `insert into public.collection_items (collection_id, work_id, position)
     values (${quote(shelf.id)}, ${quote(guarded.id)}, 1)`,
  );
  await signInWithCode(page);
  await page.goto(`/admin/collections/${shelf.id}`);
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Details saved." })).toBeVisible();
  const visitor = await playwrightRequest.newContext({ baseURL: BASE });
  expect(await (await visitor.get("/en/stories")).text()).toContain(guarded.title);
  await visitor.dispose();
});

for (const locale of LOCALES) {
  test(`${locale}: a protected chapter, through registration, a corrected email and the key`, async ({
    page,
    browser,
  }) => {
    const chapter = `/${locale}/account/read/${guarded.slug}/c-2`;
    await page.goto(`/${locale}/works/${guarded.slug}`);
    await expect(page.getByTestId("protected-landing")).toBeVisible();
    await nothingLeaks(page);

    // A visitor who opens the chapter's own address signs in first; the way on to registration
    // and back keeps the address.
    const signIn = `/${locale}/account/sign-in?next=${encodeURIComponent(chapter)}`;
    // A real HTTP redirect: it needs no JavaScript, and the router has nothing to replay later.
    const answer303 = await page.request.get(chapter, { maxRedirects: 0 });
    expect(answer303.status()).toBe(303);
    expect(new URL(answer303.headers()["location"]!, BASE).href).toBe(`${BASE}${signIn}`);
    await page.goto(chapter);
    await at(page, signIn);
    await nothingLeaks(page);
    await page.locator('main a[href*="/account/sign-up"]').filter({ visible: true }).click();
    await at(page, `/${locale}/account/sign-up?next=${encodeURIComponent(chapter)}`);

    // AUTH-03: a mistyped address, corrected.
    const wrong = newAddress();
    const right = newAddress();
    await register(page, wrong);
    const sent = page.getByTestId("sign-up-sent");
    await expect(sent).toBeFocused();
    const answer = await sent.getByTestId("account-message").textContent();
    await scan(page);
    await page.getByTestId("different-email").click();
    await expect(field(page, "email")).toBeFocused();
    await expect(field(page, "email")).toHaveValue(wrong);
    await expect(field(page, "displayName")).toHaveValue("Placeholder reader (fabricated)");
    await expect(field(page, "password")).toHaveValue("");
    await at(page, `/${locale}/account/sign-up?next=${encodeURIComponent(chapter)}`);
    const kept = await page.evaluate(() =>
      [JSON.stringify(localStorage), JSON.stringify(sessionStorage), document.cookie].join(),
    );
    expect(kept).not.toContain("example.com");
    const since = Date.now();
    await register(page, right);
    await expect(sent.getByTestId("account-message")).toHaveText(answer!);

    // The email opened in another browser: the key form, at the chapter's own address.
    const link = await emailLink(right, since, "signup");
    expect(new URL(link).searchParams.get("next")).toContain(`/${locale}/account?welcome=1&next=`);
    const elsewhere = await browser.newContext();
    const reader = await elsewhere.newPage();
    await reader.goto(link);
    await at(reader, `${chapter}?welcome=1`);
    await expect(reader.getByTestId("access-welcome")).toBeVisible();
    await expect(reader.getByTestId("access-ended")).toHaveCount(0);
    await nothingLeaks(reader);
    await scan(reader);

    // PROT-01: hidden, shown on request, hidden again on sending, emptied, focus back.
    const key = form(reader).getByTestId("key-input");
    await expect(key).toHaveAttribute("type", "password");
    await key.fill("Wrong-key-1234");
    await reader.getByTestId("key-toggle").click();
    await expect(key).toHaveAttribute("type", "text");
    await expect(key).toHaveValue("Wrong-key-1234");
    await form(reader).getByTestId("key-submit").click();
    await expect(reader.getByTestId("key-message")).not.toBeEmpty();
    await expect(reader.getByTestId("key-message")).toHaveAttribute("data-kind", "invalid");
    await expect(key).toHaveAttribute("type", "password");
    await expect(key).toHaveValue("");
    await expect(key).toBeFocused();
    await nothingLeaks(reader);
    await scan(reader);

    // The same address by keyboard alone; the chapter opens and says once that it did.
    await key.fill(KEY);
    await key.press("Enter");
    await at(reader, `${chapter}?unlocked=1`);
    await expect(reader.getByTestId("access-unlocked")).toBeVisible();
    await expect(reader.getByTestId("chapter")).toContainText(SECRET);
    expect(await reader.content()).not.toContain(KEY);
    await scan(reader);

    // And stays open: opened again, the key form does not come back.
    await reader.goto(chapter);
    await expect(reader.getByTestId("chapter")).toContainText(SECRET);
    await expect(reader.getByTestId("protected-locked")).toHaveCount(0);

    // A chapter that does not exist leads to the work, with access.
    await reader.goto(`/${locale}/account/read/${guarded.slug}/no-such-chapter`);
    await at(reader, `/${locale}/account/read/${guarded.slug}`);
    await expect(reader.getByTestId("work")).toBeVisible();
    await elsewhere.close();
  });

  test(`${locale}: a public work, straight back after confirming; a used link keeps it`, async ({
    page,
    browser,
  }) => {
    const path = `/${locale}/works/${open.slug}`;
    await page.goto(path);
    // The guest prompt's own link (a popover, opened by the reaction and comment controls).
    const href = await page
      .getByTestId("guest-prompt")
      .locator('a[href*="/account/sign-up"]')
      .getAttribute("href");
    expect(href).toBe(`/${locale}/account/sign-up?next=${encodeURIComponent(path)}`);
    const reader = await newReader(browser, locale, path);
    await at(reader.page, path);
    await expect(reader.page.getByTestId("work")).toBeVisible();
    // Opened again while signed in: the work once more.
    await reader.page.goto(reader.link);
    await at(reader.page, path);
    await reader.context.close();

    // Opened again by someone signed out: the sign-in page keeps the work.
    await page.goto(reader.link);
    await at(page, `/${locale}/account/sign-in?link=invalid&next=${encodeURIComponent(path)}`);
    await expect(page.getByTestId("link-invalid")).toBeVisible();
    await field(page, "email").fill(reader.email);
    await field(page, "password").fill(PASSWORD);
    await form(page).locator('button[type="submit"]').click();
    await at(page, path);
  });
}

test("a return address that is not a work or chapter is dropped everywhere", async ({ page }) => {
  for (const next of [
    "https://evil.example/en/works/x",
    "//evil.example/en/works/x",
    "/en/works/x?key=placeholder",
    "/en/../admin",
    "/admin",
  ]) {
    await page.goto(`/en/account/sign-up?next=${encodeURIComponent(next)}`);
    await expect(form(page)).toBeVisible();
    await expect(field(page, "next"), next).toHaveCount(0);
    const link = page.locator('main a[href*="/account/sign-in"]').filter({ visible: true });
    await expect(link).toHaveAttribute("href", "/en/account/sign-in");
  }
});

test("ended access is said only to the reader it concerns, and never why", async ({ browser }) => {
  const address = (locale: string) => `/${locale}/account/read/${guarded.slug}`;
  const former = await newReader(browser, "en", address("en"));
  const other = await newReader(browser, "en", address("en"));
  await enterKey(former.page, KEY);
  await expect(former.page.getByTestId("access-unlocked")).toBeVisible();
  await captureBaseline(browser, "protected-unlocked", `${address("en")}?unlocked=1`, {
    storageState: await former.context.storageState(),
  });

  setKey();
  for (const locale of LOCALES) {
    await former.page.goto(`${address(locale)}/c-1`);
    const ended = former.page.getByTestId("access-ended");
    await expect(ended).toHaveText(TEXT[locale].ended);
    await expect(former.page.getByTestId("protected-locked")).not.toContainText(
      TEXT[locale].reasons,
    );
    await nothingLeaks(former.page);
    await scan(former.page);
    // The account lists only what the reader can open now (OD-10, P7-7 B).
    await former.page.goto(`/${locale}/account/protected-works`);
    await expect(
      former.page.getByTestId("no-protected-works").filter({ visible: true }),
    ).toBeVisible();
    await expect(former.page.locator("main")).not.toContainText(guarded.title);

    // Another signed-in reader, and a visitor: nothing about ended access.
    await other.page.goto(address(locale));
    await expect(other.page.getByTestId("protected-locked")).toBeVisible();
    await expect(other.page.getByTestId("access-ended")).toHaveCount(0);
    const visitor = await browser.newPage();
    await visitor.goto(`/${locale}/works/${guarded.slug}`);
    await expect(visitor.getByTestId("protected-landing")).toBeVisible();
    await expect(visitor.getByTestId("access-ended")).toHaveCount(0);
    await visitor.close();
  }
  await captureBaseline(browser, "protected-ended", address("en"), {
    storageState: await former.context.storageState(),
  });

  // The current key opens it again. One reader's grant removed by the administrator leaves no
  // record (migration 14), so that reader sees the ordinary key form: a recorded limit.
  await former.page.goto(address("en"));
  await enterKey(former.page, KEY);
  await expect(former.page.getByTestId("access-unlocked")).toBeVisible();
  sql(`delete from private.work_access_grants where work_id = ${quote(guarded.id)}`);
  await former.page.goto(address("en"));
  await expect(former.page.getByTestId("protected-locked")).toBeVisible();
  await expect(former.page.getByTestId("access-ended")).toHaveCount(0);
  await nothingLeaks(former.page);
  await former.context.close();
  await other.context.close();
});

/** Every page and answer someone without access can ask for, in both languages. */
async function leakCheck(who: string, context: BrowserContext | null) {
  const api = await playwrightRequest.newContext({
    baseURL: BASE,
    ...(context ? { storageState: await context.storageState() } : {}),
  });
  const read = async (path: string, headers: Record<string, string> = {}) => {
    const response = await api.get(path, { headers });
    const body = await response.text();
    for (const secret of [SECRET, CHAPTER, KEY]) {
      expect(body, `${who}: ${path}`).not.toContain(secret);
    }
    return { response, body };
  };
  for (const locale of LOCALES) {
    for (const path of [
      "",
      "/latest",
      "/stories",
      "/collections",
      `/collections/${shelf.slug}`,
      `/search?q=${encodeURIComponent(guarded.title)}`,
      `/works/${guarded.slug}`,
      `/works/${guarded.slug}/c-1`,
      `/works/${open.slug}`,
      `/account/read/${guarded.slug}`,
      `/account/read/${guarded.slug}/c-1`,
      `/account/read/${guarded.slug}?chapter=c-1&welcome=1&unlocked=1`,
      "/account",
      "/account/protected-works",
      "/account/export",
    ]) {
      await read(`/${locale}${path}`);
      // The same page as the site's own navigation fetches it.
      await read(`/${locale}${path}`, { RSC: "1" });
    }
    // Searching for words of the text finds nothing, whatever the page echoes of the question.
    const found = await api.get(`/${locale}/search?q=${SECRET}`);
    expect(await found.text(), `${who}: search`).not.toContain(guarded.slug);

    const landing = await read(`/${locale}/works/${guarded.slug}`);
    expect(landing.body).toContain('"isAccessibleForFree":false');
    expect((await read(`/${locale}/works/${guarded.slug}/c-1`)).response.status()).toBe(404);
    const own = (await read(`/${locale}/account/read/${guarded.slug}`)).response.headers();
    expect(own["cache-control"]).toContain("no-store");
    expect(own["x-robots-tag"]).toContain("noindex");
    expect(own["content-security-policy"]).not.toContain("'unsafe-inline'");
  }
  const { body: sitemap } = await read("/sitemap.xml");
  expect(sitemap).not.toContain("/account/");
  expect(sitemap).not.toContain(`${guarded.slug}/c-`);
  await api.dispose();
}

test("nothing of a protected work reaches a visitor or a reader without access", async ({
  browser,
}) => {
  await leakCheck("visitor", null);
  const reader = await newReader(browser, "ne", `/ne/account/read/${guarded.slug}`);
  await leakCheck("reader without access", reader.context);
  await reader.context.close();

  // The Data API itself, as a visitor and as a signed-in reader without access.
  const token = await passwordToken(env("E2E_READER_EMAIL"), env("E2E_READER_PASSWORD"));
  for (const authorization of [undefined, `Bearer ${token}`]) {
    const headers = {
      apikey: publishableKey(),
      ...(authorization ? { Authorization: authorization } : {}),
    };
    const rest = async (path: string) =>
      (await fetch(`${supabaseUrl()}/rest/v1/${path}`, { headers })).text();
    expect(await rest(`works?id=eq.${guarded.id}&select=*`)).toBe("[]");
    expect(await rest(`work_sections?work_id=eq.${guarded.id}&select=*`)).toBe("[]");
    const listed = await rest(`rpc/catalogue_works?p_slugs=%7B${guarded.slug}%7D`);
    expect(listed).toContain(guarded.title);
    expect(listed).not.toContain(SECRET);
    expect(listed).not.toContain(CHAPTER);
  }
  expect(
    sql(`select count(*) from public.audit_log where meta::text like ${quote(`%${KEY}%`)}`),
  ).toBe("0");
});
