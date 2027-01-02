import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { captureBaseline } from "./design-baseline";
import { ANSWERED } from "./answered";
import { quote, sql } from "./support";

/*
 * Comments newest first (owner, 2026-12-17, before P7-5 Batch C): the writing box, then the
 * newest three threads with their replies (oldest first), then the rest behind a native
 * "Show all comments" disclosure with the total; the newest 300 comments are read, and a reply's
 * comment is never lost. Placeholder works, a fabricated reader and fabricated comments are
 * created directly in the LOCAL test database and removed at the end.
 */

test.describe.configure({ mode: "serial" });

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const run = Date.now();
const PASSWORD = `Placeholder-pass-${run}`;
const reader = { id: "", email: `e2e-comments-reader-${run}@example.com` };
const commenter = { id: "" };
type Work = { id: string; slug: string };
const works: Record<"none" | "one" | "three" | "four" | "many" | "reader", Work> = {
  none: { id: "", slug: `e2e-comments-0-${run}` },
  one: { id: "", slug: `e2e-comments-1-${run}` },
  three: { id: "", slug: `e2e-comments-3-${run}` },
  four: { id: "", slug: `e2e-comments-4-${run}` },
  many: { id: "", slug: `e2e-comments-many-${run}` },
  reader: { id: "", slug: `e2e-comments-reader-${run}` },
};
const body = (label: string) => `Placeholder comment ${label} ${run} (fabricated).`;

function insertWork(work: Work, index: number) {
  const title = `Placeholder comments work ${index} ${run}`;
  const doc = JSON.stringify({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: `Placeholder text (fabricated).` }] },
    ],
  });
  work.id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, published_doc, published_version, published_at, comments_enabled)
                values ('essay', 'published', ${quote(work.slug)}, 'en', ${quote(title)}, ${quote(doc)}::jsonb, 1, now(), true) returning id),
          d as (insert into public.work_drafts (work_id, title, doc) select id, ${quote(title)}, ${quote(doc)}::jsonb from w)
     select id from w`,
  );
}

/** A public comment `minutesAgo` minutes old, by the commenter unless another user is given. */
function addComment(
  work: Work,
  label: string,
  minutesAgo: number,
  options: { parent?: string; user?: string } = {},
) {
  return sql(`with c as (
      insert into public.comments (work_id, user_id, parent_id, body, status, created_at)
      values (${quote(work.id)}, ${quote(options.user ?? commenter.id)},
              ${options.parent ? `${quote(options.parent)}::uuid` : "null"}, ${quote(body(label))},
              'approved', now() - interval '${minutesAgo} minutes')
      returning id)
    select id from c`);
}

/** A confirmed placeholder account with a password, made in the local database. */
function insertUser(email: string, name: string, password?: string) {
  return sql(`with u as (
      insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              email_confirmed_at, confirmation_token, recovery_token,
                              email_change_token_new, email_change)
      values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated',
              'authenticated', ${quote(email)},
              ${password ? `extensions.crypt(${quote(password)}, extensions.gen_salt('bf'))` : "''"},
              '{"provider": "email", "providers": ["email"]}',
              ${quote(JSON.stringify({ display_name: name, age_declared: 13 }))}, now(), now(), now(), '', '', '', '')
      returning id, email),
    i as (
      insert into auth.identities (id, user_id, provider_id, identity_data, provider,
                                   last_sign_in_at, created_at, updated_at)
      select gen_random_uuid(), id, id::text,
             jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
             'email', now(), now(), now()
      from u)
    select id from u`);
}

async function visit(browser: Browser, path: string, options: { javaScript?: boolean } = {}) {
  const context = await browser.newContext({
    storageState: ANSWERED,
    javaScriptEnabled: options.javaScript ?? true,
  });
  const page = await context.newPage();
  await page.goto(path);
  return { page, close: () => context.close() };
}

/** The visible threads, each as its comment's and replies' labels (newest first). */
async function threadLabels(page: Page, scope = "[data-testid=comments]") {
  return page
    .locator(`${scope} [data-testid=comment-thread]`)
    .evaluateAll((items) =>
      items
        .filter((item) => (item as HTMLElement).checkVisibility())
        .map((item) =>
          Array.from(item.querySelectorAll("[data-testid=comment-body]")).map(
            (b) => /Placeholder comment (\S+)/.exec(b.textContent ?? "")?.[1] ?? "?",
          ),
        ),
    );
}

test("set up: placeholder works with 0, 1, 3, 4 and more than 300 comments", () => {
  test.setTimeout(120_000);
  commenter.id = insertUser(`e2e-comments-other-${run}@example.com`, "Placeholder commenter");
  reader.id = insertUser(reader.email, "Placeholder reader", PASSWORD);
  Object.values(works).forEach((work, index) => insertWork(work, index));

  addComment(works.one, "only", 5);

  // Three threads; the middle one has two replies, written after it.
  addComment(works.three, "t1", 30);
  const t2 = addComment(works.three, "t2", 20);
  addComment(works.three, "t3", 10);
  addComment(works.three, "t2-reply-old", 15, { parent: t2 });
  addComment(works.three, "t2-reply-new", 5, { parent: t2 });

  // Four threads; the oldest has a reply (written last), so the reply never moves its thread.
  const f1 = addComment(works.four, "f1", 40);
  addComment(works.four, "f2", 30);
  addComment(works.four, "f3", 20);
  addComment(works.four, "f4", 10);
  addComment(works.four, "f1-reply", 1, { parent: f1 });

  // More than 300: six old comments, then 300 newer ones (m1 oldest), then a reply to m1 that
  // is the newest of all. The newest 300 are the reply and m300 … m2; m1, the reply's comment,
  // is outside them and must still be read; o1 … o6 are not read (306 + 1 = 307 in all).
  sql(`insert into public.comments (work_id, user_id, body, status, created_at)
       select ${quote(works.many.id)}, ${quote(commenter.id)},
              'Placeholder comment o' || n || ' ${run} (fabricated).', 'approved',
              now() - interval '2 days' + n * interval '1 second'
       from generate_series(1, 6) as n`);
  sql(`insert into public.comments (work_id, user_id, body, status, created_at)
       select ${quote(works.many.id)}, ${quote(commenter.id)},
              'Placeholder comment m' || n || ' ${run} (fabricated).', 'approved',
              now() - interval '1 day' + n * interval '1 second'
       from generate_series(1, 300) as n`);
  const m1 = sql(`select id from public.comments where work_id = ${quote(works.many.id)}
                  and body = ${quote(body("m1"))}`);
  addComment(works.many, "m1-reply", 0, { parent: m1 });

  // The reader's work: four threads by someone else and, oldest of all, one of the reader's own.
  addComment(works.reader, "own-old", 50, { user: reader.id });
  for (const [index, label] of ["r1", "r2", "r3", "r4"].entries()) {
    addComment(works.reader, label, 40 - index * 10);
  }
});

test.afterAll(() => {
  for (const work of Object.values(works)) {
    if (work.id) sql(`delete from public.works where id = ${quote(work.id)}`);
  }
  for (const id of [reader.id, commenter.id]) {
    if (id) sql(`delete from auth.users where id = ${quote(id)}`);
  }
});

test("0, 1 and 3 comments: no disclosure; replies under their comment, oldest first", async ({
  browser,
}) => {
  const none = await visit(browser, `/en/works/${works.none.slug}`);
  // Nothing empty is announced (owner, 2026-12-27).
  await expect(none.page.getByTestId("comments")).toBeVisible();
  await expect(none.page.getByTestId("comment-list")).toHaveCount(0);
  await expect(none.page.getByTestId("comments-count")).toHaveCount(0);
  await expect(none.page.getByTestId("comments-more")).toHaveCount(0);
  await none.close();

  const one = await visit(browser, `/en/works/${works.one.slug}`);
  expect(await threadLabels(one.page)).toEqual([["only"]]);
  await expect(one.page.getByTestId("comments-count")).toHaveText("1 comment");
  await expect(one.page.getByTestId("comments-more")).toHaveCount(0);
  await one.close();

  const three = await visit(browser, `/en/works/${works.three.slug}`);
  expect(await threadLabels(three.page)).toEqual([
    ["t3"],
    ["t2", "t2-reply-old", "t2-reply-new"],
    ["t1"],
  ]);
  await expect(three.page.getByTestId("comments-count")).toHaveText("5 comments");
  await expect(three.page.getByTestId("comments-more")).toHaveCount(0);
  // The writing box comes before the comments.
  const order = await three.page.evaluate(() => {
    const start = document.querySelector(".comment-start");
    const list = document.querySelector("[data-testid=comment-list]");
    return Boolean(start && list && start.compareDocumentPosition(list) & 4);
  });
  expect(order).toBe(true);
  await three.close();
  await captureBaseline(browser, "comments-empty", `/ne/works/${works.none.slug}`);
  await captureBaseline(browser, "comments-three", `/ne/works/${works.three.slug}`);
});

test("4 comments: the newest three, the rest behind Show all comments (keyboard, both languages, both themes)", async ({
  browser,
}) => {
  for (const colorScheme of ["light", "dark"] as const) {
    const context = await browser.newContext({
      storageState: ANSWERED,
      colorScheme,
    });
    const page = await context.newPage();
    await page.goto(`/en/works/${works.four.slug}`);
    expect(await threadLabels(page)).toEqual([["f4"], ["f3"], ["f2"]]);
    const more = page.getByTestId("comments-more");
    const toggle = more.locator("summary");
    await expect(toggle).toHaveText("Show all comments (5)");
    await expect(page.getByTestId("comments-count")).toHaveText("5 comments");
    await expect(more.getByText(body("f1"))).toBeHidden();
    // 24 px target at least; clean before and after opening.
    expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    expect(
      (await new AxeBuilder({ page }).include(".engagement").withTags(AXE_TAGS).analyze())
        .violations,
    ).toEqual([]);
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(more).toHaveAttribute("open", "");
    expect(await threadLabels(page)).toEqual([["f4"], ["f3"], ["f2"], ["f1", "f1-reply"]]);
    expect(
      (await new AxeBuilder({ page }).include(".engagement").withTags(AXE_TAGS).analyze())
        .violations,
    ).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(more).not.toHaveAttribute("open", "");
    await context.close();
  }

  const nepali = await visit(browser, `/ne/works/${works.four.slug}`);
  await expect(nepali.page.getByTestId("comments-more").locator("summary")).toHaveText(
    "सबै टिप्पणी देखाउनुहोस् (५)",
  );
  await expect(nepali.page.getByTestId("comments-count")).toHaveText("५ टिप्पणी");
  await nepali.close();
  await captureBaseline(browser, "comments-four", `/ne/works/${works.four.slug}`);
  await captureBaseline(browser, "comments-open", `/ne/works/${works.four.slug}`, {
    open: "[data-testid=comments-more]",
  });
});

test("without JavaScript the disclosure still opens; phone and desktop do not scroll sideways", async ({
  browser,
}) => {
  const { page, close } = await visit(browser, `/en/works/${works.four.slug}`, {
    javaScript: false,
  });
  const more = page.getByTestId("comments-more");
  await expect(more.getByText(body("f1"))).toBeHidden();
  await more.locator("summary").click();
  await expect(more.getByText(body("f1"))).toBeVisible();
  await expect(more.getByText(body("f1-reply"))).toBeVisible();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, `${width} px`).toBeLessThanOrEqual(1);
  }
  await close();
});

test("more than 300 comments: the newest are read, a reply keeps its comment, the total is honest", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const { page, close } = await visit(browser, `/en/works/${works.many.slug}`);
  await expect(page.getByTestId("comments-count")).toHaveText("307 comments");
  const more = page.getByTestId("comments-more");
  await expect(more.locator("summary")).toHaveText("Show all comments (307)");
  await expect(page.getByTestId("comments-older")).toHaveText(
    "Only the newest 301 comments are shown here.",
  );
  expect(await threadLabels(page)).toEqual([["m300"], ["m299"], ["m298"]]);
  await more.locator("summary").click();
  const threads = await threadLabels(page);
  expect(threads).toHaveLength(300);
  // m1 is older than the newest 300 but its reply is among them: both are shown, together.
  expect(threads.at(-1)).toEqual(["m1", "m1-reply"]);
  expect(threads.at(-2)).toEqual(["m2"]);
  // The oldest six are not read, and no reply stands alone.
  expect(threads.flat().filter((label) => label.startsWith("o"))).toEqual([]);
  expect(threads.filter(([first]) => first!.endsWith("-reply"))).toEqual([]);
  await close();
});

test("a signed-in reader: writing box first; their new comment, reply and edit show at once", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/en/account/sign-in");
  const signIn = page.locator("form[data-ready]");
  await expect(signIn).toBeVisible();
  await signIn.locator('input[name="email"]').fill(reader.email);
  await signIn.locator('input[name="password"]').fill(PASSWORD);
  await signIn.locator('button[type="submit"]').click();
  // A new account's interface language is Nepali, the site's default.
  await expect(page).toHaveURL(/\/(ne|en)\/account$/);

  const thread = page.locator('[data-testid="comments"][data-ready]');
  const form = thread.getByTestId("comment-compose").getByTestId("comment-form");
  // Older comments opened before the reader's own controls have arrived stay open.
  await page.route("**/_next/static/**/*.js", async (route) => {
    await new Promise((done) => setTimeout(done, 400));
    await route.continue();
  });
  await page.goto(`/en/works/${works.reader.slug}`, { waitUntil: "commit" });
  const early = page.locator("[data-testid=comments-more]");
  await early.locator("summary").click();
  await expect(early).toHaveAttribute("open", "");
  await expect(form).toHaveCount(0);
  await expect(form).toBeVisible({ timeout: 20_000 });
  await expect(early).toHaveAttribute("open", "");
  // Scripts still held back are let through first.
  await page.unrouteAll({ behavior: "wait" });

  await page.goto(`/en/works/${works.reader.slug}`);
  await expect(form).toBeVisible();
  expect(await threadLabels(page)).toEqual([["r4"], ["r3"], ["r2"]]);
  const more = thread.getByTestId("comments-more");
  await expect(more.locator("summary")).toHaveText("Show all comments (5)");

  // A new comment: first, at once, and the total follows.
  await form.locator("textarea").fill(body("new"));
  await form.getByRole("button", { name: "Post" }).click();
  const mine = thread.locator('[data-testid="comment"][data-own]').filter({ hasText: body("new") });
  await expect(mine).toBeVisible();
  expect((await threadLabels(page))[0]).toEqual(["new"]);
  await expect(more.locator("summary")).toHaveText("Show all comments (6)");

  // A reply to a comment behind the disclosure: the disclosure stays open and the reply shows.
  await more.locator("summary").click();
  const r1 = thread.locator("[data-testid=comment]").filter({ hasText: body("r1") });
  await r1.getByRole("button", { name: "Reply" }).click();
  await r1.getByTestId("comment-form").locator("textarea").fill(body("r1-reply"));
  await r1.getByTestId("comment-form").getByRole("button", { name: "Post" }).click();
  // The posted reply's own text (the reply box, inside r1, holds the same words until then).
  await expect(
    thread
      .locator('[data-testid="comment"][data-own] [data-testid="comment-body"]')
      .filter({ hasText: body("r1-reply") }),
  ).toBeVisible();
  await expect(more).toHaveAttribute("open", "");
  expect(await threadLabels(page)).toContainEqual(["r1", "r1-reply"]);

  // An edit of the reader's own oldest comment, behind the disclosure: shown at once.
  const own = thread.locator('[data-testid="comment"][data-own]').filter({
    hasText: body("own-old"),
  });
  await own.getByRole("button", { name: "Edit" }).click();
  const editing = thread
    .locator('[data-testid="comment"]')
    .filter({ has: page.locator("textarea") });
  await editing.locator("textarea").fill(body("own-edited"));
  await editing.getByRole("button", { name: "Save changes" }).click();
  const edited = thread
    .locator('[data-testid="comment"][data-own]')
    .filter({ hasText: body("own-edited") });
  await expect(edited).toBeVisible();
  await expect(edited.getByTestId("comment-edited")).toHaveText("Edited");
  expect((await threadLabels(page)).at(-1)).toEqual(["own-edited"]);

  // Every action went through the database's rules: the reader's comments are theirs.
  expect(
    sql(`select count(*) from public.comments where work_id = ${quote(works.reader.id)}
         and user_id = ${quote(reader.id)}`),
  ).toBe("3");
});
