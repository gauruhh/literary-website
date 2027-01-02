import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { ANSWERED } from "./answered";
import { passwordToken, publishableKey, quote, sql, supabaseUrl } from "./support";

/**
 * Reactions and comments after the owner's approved pictures (2026-12-27): the totals, a compact
 * toolbar with Like and Comment, a floating choice of five, one reaction per reader, and one
 * line to write in that opens into a writing area. LOCAL stack, fabricated readers, works and
 * comments only; everything is removed at the end.
 *
 * The page scans run in Chromium and WebKit; Firefox runs every other check here (its crash
 * after a scan is findings 7, 12 and 13, tested and reported by firefox-diagnostics.spec.ts).
 */
test.setTimeout(120_000);

const run = Date.now();
const PASSWORD = `Placeholder${run % 1000}Aa`;
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const KINDS = ["loved", "heartbreaking", "thought_provoking", "beautiful", "emotional"] as const;
const NAMES = {
  en: ["Love", "Heartbroken", "Thought-provoking", "Beautiful", "Touched"],
  ne: ["मन पर्‍यो", "मन दुख्यो", "सोच्न बाध्य बनायो", "सुन्दर", "भावुक बनायो"],
};
const made: string[] = [];
let count = 0;
const text = (label: string) => `Placeholder ${label} ${run} (fabricated).`;

function work({ locked = false } = {}) {
  const slug = `e2e-engage-${run}-${(count += 1)}`;
  const title = text("engagement work");
  const doc = JSON.stringify({
    type: "doc",
    content: Array.from({ length: 6 }, () => ({
      type: "paragraph",
      content: [{ type: "text", text: "Placeholder text (fabricated). ".repeat(12).trim() }],
    })),
  });
  const id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, excerpt, published_doc, published_version, published_at, comments_enabled, access_level)
                values ('essay', 'published', ${quote(slug)}, 'en', ${quote(title)}, 'Placeholder description (fabricated).', ${quote(doc)}::jsonb, 1, now(), true, ${quote(locked ? "protected" : "public")}) returning id),
          d as (insert into public.work_drafts (work_id, title, doc) select id, ${quote(title)}, ${quote(doc)}::jsonb from w)
     select id from w`,
  );
  made.push(id);
  return { id, slug };
}

function user(name = "Placeholder reader") {
  const email = `e2e-engage-${run}-${(count += 1)}@example.com`;
  const id = sql(`with u as (
      insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              email_confirmed_at, confirmation_token, recovery_token,
                              email_change_token_new, email_change)
      values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated',
              'authenticated', ${quote(email)},
              extensions.crypt(${quote(PASSWORD)}, extensions.gen_salt('bf')),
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
  return { id, email };
}
type User = ReturnType<typeof user>;

const react = (workId: string, by: User, kind: string) =>
  sql(`insert into public.reactions (work_id, user_id, kind)
       values (${quote(workId)}, ${quote(by.id)}, ${quote(kind)})`);
const comment = (workId: string, by: User, body: string, parent?: string) =>
  sql(`with c as (insert into public.comments (work_id, user_id, parent_id, body, status, created_at)
       values (${quote(workId)}, ${quote(by.id)}, ${parent ? `${quote(parent)}::uuid` : "null"}, ${quote(body)}, 'approved', now() - interval '5 minutes')
       returning id) select id from c`);
/** The stored reactions of one reader to one work, in the database itself. */
const stored = (workId: string, by: User) =>
  sql(`select coalesce(string_agg(kind::text, ',' order by kind::text), '') from public.reactions
       where work_id = ${quote(workId)} and user_id = ${quote(by.id)}`);
const comments = (workId: string) =>
  Number(sql(`select count(*) from public.comments where work_id = ${quote(workId)}`));

async function signIn(page: Page, as: User) {
  const form = page.locator("form[data-ready]").filter({ has: page.locator('[name="email"]') });
  await form.locator('input[name="email"]').fill(as.email);
  await form.locator('input[name="password"]').fill(PASSWORD);
  await form.locator('button[type="submit"]').click();
}
const like = (page: Page) => page.getByTestId("like");
const picker = (page: Page) => page.getByTestId("reaction-picker");
const option = (page: Page, kind: string) => picker(page).locator(`[data-kind="${kind}"]`);
const total = (page: Page) => page.getByTestId("reactions-total");
const compose = (page: Page) => page.getByTestId("comment-compose").getByTestId("comment-form");
const field = (page: Page) => compose(page).locator("textarea");
const box = async (locator: Locator) => (await locator.boundingBox())!;

/** The reader's own controls have replaced the visitors'. */
async function ready(page: Page) {
  await expect(page.getByTestId("choose-reaction")).toBeEnabled();
  await expect(compose(page)).toBeVisible();
}
async function open(
  browser: Browser,
  path: string,
  as?: User,
  options: Parameters<Browser["newContext"]>[0] = {},
) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: ANSWERED,
    ...options,
  });
  const page = await context.newPage();
  if (as) {
    await page.goto("/en/account/sign-in");
    await signIn(page, as);
    await expect(page).toHaveURL(/\/(ne|en)\/account$/);
  }
  await page.goto(path);
  if (as) await ready(page);
  return { page, close: () => context.close() };
}
async function scan(page: Page, where: string) {
  if (test.info().project.name === "firefox") return;
  // What is opening has opened: colours half-way through a fade are not the page's colours.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((one) => one.finished.catch(() => undefined))),
  );
  // The refresh after a reaction can take the page's title away for 0.3 s (OI-S19).
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  expect(violations.map((v) => `${where}: ${v.id} ${v.nodes.length}`)).toEqual([]);
}

test.afterAll(() => {
  for (const id of made) sql(`delete from public.works where id = ${quote(id)}`);
  sql(`delete from auth.users where email like ${quote(`e2e-engage-${run}-%@example.com`)}`);
});

test("a visitor: nothing empty, two equal halves, and every way of taking part asks to sign in", async ({
  browser,
}) => {
  const quiet = work();
  const { page, close } = await open(browser, `/en/works/${quiet.slug}`);
  await expect(page.getByTestId("engagement-toolbar")).toBeVisible();
  // No zero, no empty line, no "no comments yet", no picture of anybody.
  await expect(page.getByTestId("engagement-summary")).toHaveCount(0);
  await expect(page.getByTestId("comment-list")).toHaveCount(0);
  await expect(page.getByTestId("engagement")).not.toContainText(/No comments|\b0\b/);
  await expect(page.locator(".engagement img")).toHaveCount(0);
  const halves = await page.locator(".engage-half").evaluateAll((all) =>
    all.map((half) => {
      const { width, height } = half.getBoundingClientRect();
      return { width, height };
    }),
  );
  expect(halves).toHaveLength(2);
  expect(Math.abs(halves[0]!.width - halves[1]!.width)).toBeLessThan(1);
  for (const half of halves) expect(half.height).toBeGreaterThanOrEqual(44);
  await scan(page, "visitor, empty");
  await close();

  const [mira, hari] = [user("Placeholder Mira"), user("Placeholder Hari")];
  const busy = work();
  react(busy.id, mira, "beautiful");
  react(busy.id, hari, "loved");
  const parent = comment(busy.id, mira, text("comment one"));
  comment(busy.id, hari, text("reply one"), parent);
  const path = `/en/works/${busy.slug}`;
  const guest = await open(browser, path);
  await expect(total(guest.page)).toHaveText("2");
  await expect(guest.page.locator(".engage-emojis .reaction-emoji")).toHaveCount(2);
  await expect(guest.page.getByTestId("comments-count")).toHaveText("2 comments");
  await expect(guest.page.getByTestId("comments-count")).toHaveAttribute("href", "#comments");
  await expect(guest.page.getByTestId("comment-body")).toHaveCount(2);
  // The totals name nobody: names stand only beside the comments their writers signed.
  const summary = guest.page.getByTestId("engagement-summary");
  await expect(summary.locator("img, .avatar")).toHaveCount(0);
  await expect(summary).not.toContainText("Placeholder");

  const prompt = guest.page.getByTestId("guest-prompt");
  const back = `/en/account/sign-in?next=${encodeURIComponent(path)}`;
  for (const control of [
    guest.page.getByTestId("reactions-open"),
    like(guest.page),
    guest.page.getByTestId("comment-button"),
    guest.page.locator(".comment-start"),
    guest.page.getByTestId("comment-list").getByRole("button", { name: "Reply" }),
  ]) {
    await expect(prompt).toBeHidden();
    await control.click();
    await expect(prompt).toBeVisible();
    await expect(prompt.locator(`a[href="${back}"]`)).toBeVisible();
    await guest.page.keyboard.press("Escape");
  }
  await expect(prompt).toBeHidden();
  await expect(picker(guest.page)).toHaveCount(0);
  await expect(guest.page.getByTestId("reaction-list")).toHaveCount(0);
  await scan(guest.page, "visitor, busy");
  await guest.close();
  expect(stored(busy.id, mira)).toBe("beautiful");
  expect(comments(busy.id)).toBe(2);
});

test("one reaction: given, changed, taken back; the totals and the database agree each time", async ({
  browser,
}) => {
  const [reader, other] = [user(), user()];
  const { id, slug } = work();
  react(id, other, "loved");
  const { page, close } = await open(browser, `/en/works/${slug}`, reader);
  await expect(like(page)).toHaveAccessibleName("Like");
  await expect(like(page)).toHaveAttribute("aria-pressed", "false");
  await expect(total(page)).toHaveText("1");

  // Like is Love. The page is where the click will need it, so the two boxes can be compared.
  await like(page).scrollIntoViewIfNeeded();
  const bar = await box(page.getByTestId("engagement-toolbar"));
  const visible = () =>
    like(page).evaluate((button) =>
      [...button.querySelectorAll<HTMLElement>("svg, .reaction-emoji, .engage-label")].map(
        (part) => part.textContent || "heart",
      ),
    );
  expect(await visible()).toEqual(["heart", "Like"]);
  await like(page).click();
  await expect(like(page)).toHaveAccessibleName("Love");
  await expect(like(page)).toHaveAttribute("aria-pressed", "true");
  // Only the emoji is seen (owner, 2026-12-27); the toolbar keeps its size.
  expect(await visible()).toEqual(["❤️"]);
  expect(await box(page.getByTestId("engagement-toolbar"))).toEqual(bar);
  await expect(like(page).locator(".reaction-emoji")).toHaveText("❤️");
  await expect(total(page)).toHaveText("2");
  await expect.poll(() => stored(id, reader)).toBe("loved");

  // Each of the others replaces it: never two, and the total does not grow.
  for (const [at, kind] of KINDS.entries()) {
    if (kind === "loved") continue;
    await page.getByTestId("choose-reaction").click();
    await expect(picker(page).locator('[aria-pressed="true"]')).toHaveCount(1);
    await option(page, kind).click();
    await expect(picker(page)).toHaveCount(0);
    await expect(like(page)).toHaveAccessibleName(NAMES.en[at]!);
    await expect(total(page)).toHaveText("2");
    await expect.poll(() => stored(id, reader)).toBe(kind);
  }

  // It is still there after a reload, and other people see the same total.
  await page.reload();
  await ready(page);
  await expect(like(page)).toHaveAccessibleName("Touched");
  await expect(total(page)).toHaveText("2");
  const visitor = await open(browser, `/en/works/${slug}`);
  await expect(total(visitor.page)).toHaveText("2");
  await expect(like(visitor.page)).toHaveAccessibleName("Like");
  await visitor.close();

  // The active one, chosen again, goes; so it does with the main button.
  await page.getByTestId("choose-reaction").click();
  await option(page, "emotional").click();
  await expect(like(page)).toHaveAccessibleName("Like");
  expect(await visible()).toEqual(["heart", "Like"]);
  await expect(total(page)).toHaveText("1");
  await expect.poll(() => stored(id, reader)).toBe("");
  await like(page).click();
  await expect.poll(() => stored(id, reader)).toBe("loved");
  await like(page).click();
  await expect.poll(() => stored(id, reader)).toBe("");
  await expect(total(page)).toHaveText("1");
  expect(stored(id, other)).toBe("loved");
  await close();
});

test("quick presses, two windows and requests that arrive together end with one reaction", async ({
  browser,
}) => {
  const reader = user();
  const { id, slug } = work();
  const { page, close } = await open(browser, `/en/works/${slug}`, reader);
  // Five presses faster than any answer: given, taken back, given, taken back, given.
  await like(page).evaluate(async (button: HTMLElement) => {
    for (let press = 0; press < 5; press += 1) {
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
  await expect(like(page)).toHaveAccessibleName("Love");
  await expect.poll(() => stored(id, reader)).toBe("loved");
  await expect(total(page)).toHaveText("1");

  const second = await open(browser, `/en/works/${slug}`, reader);
  await second.page.getByTestId("choose-reaction").click();
  await option(second.page, "beautiful").click();
  await expect.poll(() => stored(id, reader)).toBe("beautiful");
  await expect(total(second.page)).toHaveText("1");
  await second.close();
  // The first window still shows Love; its next choice replaces what the second one chose.
  await page.getByTestId("choose-reaction").click();
  await option(page, "heartbreaking").click();
  await expect.poll(() => stored(id, reader)).toBe("heartbreaking");
  await expect(total(page)).toHaveText("1");
  await close();

  // Past the website: a signed-in reader's own requests to the database, all at the same time.
  // The database alone keeps the rule (migration 19).
  const token = await passwordToken(reader.email, PASSWORD);
  for (let round = 0; round < 3; round += 1) {
    const answers = await Promise.all(
      KINDS.map((kind) =>
        fetch(`${supabaseUrl()}/rest/v1/reactions`, {
          method: "POST",
          headers: {
            apikey: publishableKey(),
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ work_id: id, kind }),
        }).then((response) => response.status),
      ),
    );
    // 201: taken; 409: the same one again. Nothing else, and exactly one is left.
    expect(answers.filter((status) => status !== 201 && status !== 409)).toEqual([]);
    expect(KINDS).toContain(stored(id, reader));
  }
  const all = sql(`select loved + heartbreaking + thought_provoking + beautiful + emotional
                   from public.work_engagement where work_id = ${quote(id)}`);
  expect(all).toBe("1");
});

test("the choice opens by resting the mouse, the arrow and the keyboard, and never moves the page", async ({
  browser,
}) => {
  const reader = user();
  const { id, slug } = work();
  comment(id, user(), text("comment"));
  const { page, close } = await open(browser, `/en/works/${slug}`, reader);
  await like(page).scrollIntoViewIfNeeded();
  const toolbar = page.getByTestId("engagement-toolbar");
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  const before = { bar: await box(toolbar), height: await height() };

  // Resting the mouse; crossing the small gap keeps it open; leaving closes it.
  await like(page).hover();
  await expect(picker(page)).toBeVisible();
  await page.waitForTimeout(250);
  expect(await box(toolbar)).toEqual(before.bar);
  expect(await height()).toBe(before.height);
  const floating = await box(picker(page));
  expect(floating.y + floating.height).toBeLessThanOrEqual(before.bar.y + 1);
  await expect(picker(page).getByRole("button")).toHaveCount(5);
  for (const [at, name] of NAMES.en.entries()) {
    const button = picker(page).getByRole("button", { name, exact: true });
    await expect(button).toHaveAttribute("data-kind", KINDS[at]!);
    const size = await box(button);
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
    // All five in one row.
    expect(Math.abs(size.y - floating.y)).toBeLessThan(12);
  }
  await option(page, "beautiful").hover();
  await page.waitForTimeout(500);
  await expect(picker(page)).toBeVisible();
  await expect(option(page, "beautiful").locator(".reaction-emoji")).toHaveCSS("scale", "1.2");
  await page.mouse.move(5, 5);
  await expect(picker(page)).toHaveCount(0);
  // Resting alone never reacts.
  expect(stored(id, reader)).toBe("");

  // The arrow opens it at once and keeps it open; outside closes it.
  const arrow = page.getByTestId("choose-reaction");
  await arrow.click();
  await expect(picker(page)).toBeVisible();
  await page.mouse.move(5, 5);
  await page.waitForTimeout(500);
  await expect(picker(page)).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(picker(page)).toHaveCount(0);

  // The keyboard alone: open, move, choose; the focus stays with the control.
  await arrow.focus();
  await page.keyboard.press("Enter");
  await expect(option(page, "loved")).toBeFocused();
  await expect(arrow).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(option(page, "thought_provoking")).toBeFocused();
  await scan(page, "choice open");
  await page.keyboard.press("Escape");
  await expect(picker(page)).toHaveCount(0);
  await expect(arrow).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(option(page, "loved")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(like(page)).toHaveAccessibleName("Heartbroken");
  await expect.poll(() => stored(id, reader)).toBe("heartbreaking");
  // The focus is still inside the control, not lost to the page.
  await expect(page.getByTestId("reactions").locator(":focus")).toHaveCount(1);

  // Without room above, it opens below, inside the window.
  await page.setViewportSize({ width: 1280, height: 420 });
  await toolbar.evaluate((bar) => window.scrollBy(0, bar.getBoundingClientRect().top - 4));
  await page.waitForTimeout(100);
  // Pressed from inside the page: Playwright's own click scrolls first in Firefox.
  await arrow.evaluate((button: HTMLElement) => button.click());
  await expect(picker(page)).toHaveAttribute("data-below", "");
  expect((await box(picker(page))).y).toBeGreaterThan(0);
  await close();
});

test("a long press opens the choice and never reacts by itself; a tap does", async ({
  browser,
}) => {
  const reader = user();
  const { id, slug } = work();
  const { page, close } = await open(browser, `/en/works/${slug}`, reader, {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await like(page).scrollIntoViewIfNeeded();
  // Playwright cannot hold a finger down in every browser: the same events, in their order.
  const finger = (...events: [type: string, y?: number][]) =>
    like(page).evaluate((button, all) => {
      for (const [type, y] of all) {
        button.dispatchEvent(
          new PointerEvent(type, {
            pointerType: "touch",
            pointerId: 7,
            isPrimary: true,
            bubbles: true,
            cancelable: true,
            clientX: 100,
            clientY: y ?? 100,
            detail: 1,
          }),
        );
      }
    }, events);
  await finger(["pointerdown"]);
  await expect(picker(page)).toBeVisible();
  await finger(["pointerup"], ["click"]);
  await page.waitForTimeout(400);
  await expect(picker(page)).toBeVisible();
  await expect(like(page)).toHaveAccessibleName("Like");
  expect(stored(id, reader)).toBe("");
  await option(page, "beautiful").tap();
  await expect(like(page)).toHaveAccessibleName("Beautiful");
  await expect.poll(() => stored(id, reader)).toBe("beautiful");

  await page.waitForTimeout(700);
  await expect(picker(page)).toHaveCount(0);

  // A finger that moves is scrolling: nothing opens. (Both at once: a slow test must not turn the
  // time between them into a long press.)
  await finger(["pointerdown"], ["pointermove", 140]);
  await page.waitForTimeout(700);
  await expect(picker(page)).toHaveCount(0);
  await finger(["pointercancel"]);

  await like(page).tap();
  await expect(like(page)).toHaveAccessibleName("Like");
  await expect.poll(() => stored(id, reader)).toBe("");
  await like(page).tap();
  await expect.poll(() => stored(id, reader)).toBe("loved");
  await close();
});

test("a refused or lost reaction falls back to what is stored, with the right total", async ({
  browser,
}) => {
  const reader = user();
  const { id, slug } = work();
  const path = `/en/works/${slug}`;
  react(id, reader, "loved");
  const { page, close } = await open(browser, path, reader);
  await expect(like(page)).toHaveAccessibleName("Love");
  const said = page.getByTestId("reaction-error");

  await page.context().setOffline(true);
  await like(page).click();
  await expect(said).not.toBeEmpty();
  await expect(like(page)).toHaveAccessibleName("Love");
  await expect(total(page)).toHaveText("1");
  await page.context().setOffline(false);

  // The request itself is lost: the wish falls away and the message says so.
  await page.route(`**${path}`, (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await page.getByTestId("choose-reaction").click();
  await option(page, "beautiful").click();
  await expect(said).not.toBeEmpty();
  await expect(like(page)).toHaveAccessibleName("Love");
  await expect(total(page)).toHaveText("1");
  await page.unroute(`**${path}`);
  expect(stored(id, reader)).toBe("loved");

  // And afterwards everything works again.
  await like(page).click();
  await expect(like(page)).toHaveAccessibleName("Like");
  await expect.poll(() => stored(id, reader)).toBe("");
  await expect(total(page)).toHaveCount(0);
  await close();
});

test("one line to write in: it opens, counts, cancels, posts once and keeps every word", async ({
  browser,
}) => {
  const [reader, other] = [user("Placeholder writer"), user("Placeholder Mira")];
  const { id, slug } = work();
  const first = comment(id, other, text("their comment"));
  const path = `/en/works/${slug}`;
  const { page, close } = await open(browser, path, reader);
  const post = compose(page).getByRole("button", { name: "Post comment" });
  const failure = page.getByTestId("comment-status");
  const rules = page.getByTestId("comment-compose").locator("details");

  // The browser's own "Please fill out this field" (owner, 2026-12-27): nothing here can cause
  // it, neither resting the mouse on the empty field nor any press below.
  await page.evaluate(() => {
    const seen = ((window as unknown as { invalid: string[] }).invalid = []) as string[];
    document.addEventListener("invalid", () => seen.push("invalid"), true);
  });
  await expect(page.locator(".engagement :is(input, textarea)[required]")).toHaveCount(0);
  await expect(page.locator(".engagement form:not([novalidate])")).toHaveCount(0);

  // Closed: one line, the reader's own letter beside it, no instructions, no buttons.
  expect((await box(field(page))).height).toBeLessThan(52);
  await expect(page.getByTestId("comment-compose").locator(".avatar")).toHaveText("P");
  await expect(post).toHaveCount(0);
  await expect(rules).toHaveCount(0);

  // The toolbar's Comment opens it with the focus inside.
  await page.getByTestId("comment-button").click();
  await expect(field(page)).toBeFocused();
  expect((await box(field(page))).height).toBeGreaterThan(80);
  await expect(page.getByTestId("comment-counter")).toContainText("4,000");
  // Empty, or only spaces and new lines: nothing can be sent, and nothing complains.
  await expect(post).toBeDisabled();
  await field(page).fill("  \n ");
  await expect(post).toBeDisabled();
  await compose(page).evaluate((form: HTMLFormElement) => form.requestSubmit());
  await expect(page.getByTestId("comment-status")).toBeEmpty();
  expect(comments(id)).toBe(1);
  await field(page).fill("");
  await page.keyboard.type("Placeholder");
  await expect(page.getByTestId("comment-counter")).toContainText("11");
  await expect(field(page)).toHaveAttribute("maxlength", "4000");
  await expect(rules).not.toHaveAttribute("open", "");
  await rules.locator("summary").click();
  await expect(rules).toHaveAttribute("open", "");
  await scan(page, "writing");

  // Cancel empties and closes it.
  await compose(page).getByRole("button", { name: "Cancel" }).click();
  await expect(field(page)).toHaveValue("");
  await expect(post).toHaveCount(0);

  // A lost request and a missing connection keep the words and the open field.
  const words = text("kept words");
  await field(page).click();
  await field(page).fill(words);
  await page.route(`**${path}`, (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await post.click();
  await expect(failure).not.toBeEmpty();
  await expect(field(page)).toHaveValue(words);
  await page.unroute(`**${path}`);
  await page.context().setOffline(true);
  await post.click();
  await expect(failure).not.toBeEmpty();
  await expect(field(page)).toHaveValue(words);
  await page.context().setOffline(false);
  expect(comments(id)).toBe(1);

  // Three presses at once send one comment; then the field is one line again.
  await compose(page).evaluate((form: HTMLFormElement) => {
    for (let press = 0; press < 3; press += 1) form.requestSubmit();
  });
  await expect(page.getByTestId("comment-body").filter({ hasText: words })).toBeVisible();
  await expect(field(page)).toHaveValue("");
  await expect(page.getByTestId("comment-status")).not.toBeEmpty();
  await expect(post).toHaveCount(0);
  await expect(page.getByTestId("comments-count")).toHaveText("2 comments");
  expect(comments(id)).toBe(2);

  // A reply that is refused says so where it was written, and keeps the words.
  const theirs = page.getByTestId("comment").filter({ hasText: text("their comment") });
  await theirs.getByRole("button", { name: "Reply" }).click();
  await expect(theirs.locator("textarea")).toBeFocused();
  await expect(theirs.getByRole("button", { name: "Post reply" })).toBeDisabled();
  await expect(page.locator(".engagement form:not([novalidate])")).toHaveCount(0);
  const links = "https://a.example https://b.example https://c.example";
  await theirs.locator("textarea").fill(links);
  await theirs.getByRole("button", { name: "Post reply" }).click();
  await expect(theirs.getByTestId("comment-problem")).toContainText(/links/);
  await expect(theirs.locator("textarea")).toHaveValue(links);
  await theirs.getByRole("button", { name: "Cancel" }).click();
  await expect(theirs.getByRole("button", { name: "Reply" })).toBeFocused();
  await theirs.getByRole("button", { name: "Reply" }).click();
  await theirs.locator("textarea").fill(text("a reply"));
  await theirs.getByRole("button", { name: "Post reply" }).click();
  await expect(page.getByTestId("comment-body").filter({ hasText: text("a reply") })).toBeVisible();
  expect(sql(`select count(*) from public.comments where parent_id = ${quote(first)}`)).toBe("1");
  expect(await page.evaluate(() => (window as unknown as { invalid: string[] }).invalid)).toEqual(
    [],
  );
  await close();
});

test("who reacted: names for signed-in readers, by reaction and page by page", async ({
  browser,
}) => {
  const [reader, before] = [user("Placeholder reader"), user("Placeholder Earlier")];
  const { id, slug } = work();
  // 23 with a name (the newest first), and one from before names were shown.
  for (let n = 1; n <= 23; n += 1) {
    react(id, user(`Placeholder person ${n}`), n % 4 === 0 ? "beautiful" : "loved");
    sql(`update public.reactions set created_at = now() - interval '1 hour' + interval '${n} seconds'
         where work_id = ${quote(id)} and created_at > now() - interval '1 minute'`);
  }
  react(id, before, "loved");
  sql(`update public.reactions set shown_as = null, created_at = now() - interval '9 days'
       where work_id = ${quote(id)} and user_id = ${quote(before.id)}`);
  const { page, close } = await open(browser, `/en/works/${slug}`, reader);
  await expect(page.getByTestId("reaction-notice")).toHaveText(
    "Signed-in readers can see your name, picture and reaction.",
  );
  await expect(like(page)).toHaveAccessibleDescription(/can see your name/);
  const opener = page.getByTestId("reactions-open");
  await expect(opener).toHaveAccessibleName("Reactions: 24 (Love, Beautiful)");
  await opener.scrollIntoViewIfNeeded();
  const place = await page.evaluate(() => window.scrollY);
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/avatar/reaction/")) asked.push(request.url());
  });

  // Nothing about names is in the page before the list is opened.
  expect(await page.content()).not.toContain("Placeholder person");
  await opener.focus();
  await page.keyboard.press("Enter");
  const list = page.getByTestId("reaction-list");
  await expect(list).toBeVisible();
  await expect(list).toHaveAccessibleName("Readers who reacted");
  await expect(list.locator("h1, h2, h3")).toHaveCount(0);
  await expect(list.getByRole("tab")).toHaveText([/^All 24$/, /Love 19$/, /Beautiful 5$/]);
  const tab = (name: RegExp) => list.getByRole("tab", { name });
  await expect(tab(/^All/)).toHaveAttribute("aria-selected", "true");
  await expect(tab(/^All/)).toBeFocused();
  const people = list.getByTestId("reaction-person");
  await expect(people).toHaveCount(20);
  await expect(people.first()).toContainText("Placeholder person 23");
  await expect(list.locator("a")).toHaveCount(0);
  await scan(page, "who reacted");

  // The next page: the other three, nobody twice; the earlier reaction is counted only.
  await list.getByTestId("reaction-list-more").click();
  await expect(people).toHaveCount(23);
  await expect(list.getByTestId("reaction-list-more")).toHaveCount(0);
  await expect(list.getByRole("tabpanel")).toBeFocused();
  const names = await people.locator(".people-name").allTextContents();
  expect(new Set(names).size).toBe(23);
  expect(names).not.toContain("Placeholder Earlier");
  await expect(list.getByTestId("reaction-list-status")).toHaveText(
    "Earlier reactions are counted without names.",
  );

  // One reaction only, with the keyboard.
  await tab(/^All/).focus();
  await page.keyboard.press("End");
  await expect(tab(/Beautiful/)).toBeFocused();
  await expect(tab(/Beautiful/)).toHaveAttribute("aria-selected", "true");
  await expect(people).toHaveCount(5);
  await expect(people.first()).toContainText("Placeholder person 20");
  await expect(people.first()).toContainText("Beautiful");
  await expect(list.getByTestId("reaction-list-status")).toBeEmpty();

  // Escape, the button and the dimmed page close it; the place and the focus are as before.
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(place);
  await opener.click();
  await list.getByTestId("reaction-list-close").click();
  await expect(list).toHaveCount(0);
  await opener.click();
  await expect(list).toBeVisible();
  await page.mouse.click(8, 450);
  await expect(list).toHaveCount(0);

  // The reader's own reaction is in the list, and gone again when they take it back.
  await like(page).click();
  await expect(total(page)).toHaveText("25");
  await opener.click();
  await expect(people.first()).toContainText("Placeholder reader");
  await expect(tab(/^All/)).toHaveText("All 25");
  await page.keyboard.press("Escape");
  await like(page).click();
  await expect(total(page)).toHaveText("24");
  await opener.click();
  await expect(people.first()).toContainText("Placeholder person 23");
  // Nobody here has a picture, so none was asked for.
  expect(asked).toEqual([]);
  await close();
});

test("who reacted on a phone: a sheet from the bottom that a pull down closes; failures say so", async ({
  browser,
}) => {
  const { id, slug } = work();
  for (const kind of KINDS) react(id, user(`Placeholder ${kind}`), kind);
  const path = `/ne/works/${slug}`;
  for (const width of [320, 390]) {
    const { page, close } = await open(browser, path, user(), {
      viewport: { width, height: 844 },
      hasTouch: true,
      colorScheme: "dark",
    });
    const list = page.getByTestId("reaction-list");
    await page.getByTestId("reactions-open").tap();
    await expect(list.getByTestId("reaction-person")).toHaveCount(5);
    await expect(list.getByRole("tab").first()).toHaveText("सबै ५");
    await page.waitForTimeout(250);
    const sheet = await box(list);
    expect(sheet.x).toBe(0);
    expect(Math.round(sheet.width)).toBe(width);
    expect(Math.round(sheet.y + sheet.height)).toBe(844);
    // Every filter can be reached: the row moves sideways, the page does not.
    await page.keyboard.press("End");
    const last = await box(list.getByRole("tab").last());
    expect(last.x + last.width).toBeLessThanOrEqual(width);
    await expect(list.getByTestId("reaction-person")).toHaveCount(1);
    // A shorter list does not make the sheet jump.
    expect(Math.abs((await box(list)).y - sheet.y)).toBeLessThan(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await scan(page, `sheet ${width}`);
    // A short pull springs back; a longer one closes.
    const pull = (distance: number) =>
      list.locator(".people-grip").evaluate((grip, by) => {
        grip.setPointerCapture = () => {};
        for (const [type, y] of [
          ["pointerdown", 0],
          ["pointermove", by / 2],
          ["pointermove", by],
          ["pointerup", by],
        ] as const)
          grip.dispatchEvent(
            new PointerEvent(type, {
              pointerType: "touch",
              pointerId: 9,
              bubbles: true,
              clientY: y,
            }),
          );
      }, distance);
    await pull(40);
    await page.waitForTimeout(100);
    await expect(list).toBeVisible();
    expect(Math.abs((await box(list)).y - sheet.y)).toBeLessThan(1);
    await pull(160);
    await expect(list).toHaveCount(0);

    // A lost request says so, and trying again brings the names.
    await page.route(`**${path}`, (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await page.getByTestId("reactions-open").tap();
    await expect(list.getByTestId("reaction-list-status")).toHaveText("नामहरू ल्याउन सकिएन।");
    await page.unroute(`**${path}`);
    await list.getByRole("button", { name: "फेरि प्रयास गर्नुहोस्" }).tap();
    await expect(list.getByTestId("reaction-person")).toHaveCount(5);
    await close();
  }
});

test("who reacted stays closed to visitors and to readers without access, whatever they ask", async () => {
  const [stranger, inside] = [user(), user("Placeholder Inside")];
  const [open, locked] = [work(), work({ locked: true })];
  react(open.id, inside, "loved");
  react(locked.id, inside, "loved");
  const refs = [open, locked].map(({ id }) =>
    sql(`select string_agg(shown_as::text, '') from public.reactions where work_id = ${quote(id)}`),
  );
  const ask = async (name: string, body: object, token?: string) => {
    const response = await fetch(`${supabaseUrl()}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        apikey: publishableKey(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    return { ok: response.ok, text: await response.text() };
  };
  for (const { id } of [open, locked]) {
    const answer = await ask("work_reactions", { p_work_id: id });
    expect(answer.ok).toBe(false);
    expect(answer.text).not.toContain("Placeholder Inside");
  }
  expect((await ask("reaction_picture", { p_ref: refs[0] })).ok).toBe(false);
  const token = await passwordToken(stranger.email, PASSWORD);
  const names = await ask("work_reactions", { p_work_id: open.id }, token);
  expect(names.text).toContain("Placeholder Inside");
  // The name, the reaction and a number of its own: no account, no address.
  expect(names.text).not.toContain(inside.id);
  expect(names.text).not.toContain("@");
  expect(await ask("work_reactions", { p_work_id: locked.id }, token)).toEqual({
    ok: true,
    text: "[]",
  });
  expect((await ask("reaction_picture", { p_ref: refs[1] }, token)).text).toBe("null");
  // The table itself gives nobody else's rows.
  const rows = await fetch(`${supabaseUrl()}/rest/v1/reactions?select=*&work_id=eq.${open.id}`, {
    headers: { apikey: publishableKey(), Authorization: `Bearer ${token}` },
  });
  expect(await rows.json()).toEqual([]);
});

test("a session that ended: the words come back after signing in again", async ({ browser }) => {
  const reader = user();
  const { id, slug } = work();
  const path = `/en/works/${slug}`;
  const { page, close } = await open(browser, path, reader);
  const words = text("written before the session ended");
  await field(page).click();
  await field(page).fill(words);
  await page.context().clearCookies();
  await compose(page).getByRole("button", { name: "Post comment" }).click();
  const prompt = page.getByTestId("guest-prompt");
  await expect(prompt).toBeVisible();
  await expect(field(page)).toHaveValue(words);
  await prompt.locator('a[href*="/account/sign-in"]').click();
  await expect(page).toHaveURL(/\/account\/sign-in/);
  await signIn(page, reader);
  // The same work, in the language the account prefers (a new account's is Nepali).
  await expect(page).toHaveURL(new RegExp(`/(en|ne)/works/${slug}$`));
  await ready(page);
  await expect(field(page)).toHaveValue(words);
  expect(comments(id)).toBe(0);
  // Read back once: a later visit starts empty.
  await page.reload();
  await ready(page);
  await expect(field(page)).toHaveValue("");
  await close();
});

test("a protected work gives a stranger no totals and takes no reaction or comment", async ({
  browser,
}) => {
  const [reader, other] = [user(), user()];
  const { id, slug } = work({ locked: true });
  react(id, other, "loved");
  comment(id, other, text("inside the protected work"));
  const { page, close } = await open(browser, `/en/works/${slug}`);
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByTestId("engagement")).toHaveCount(0);
  expect(await page.content()).not.toContain("inside the protected work");
  await close();
  const token = await passwordToken(reader.email, PASSWORD);
  for (const [table, row] of [
    ["reactions", { work_id: id, kind: "loved" }],
    ["comments", { work_id: id, body: text("from outside") }],
  ] as const) {
    const response = await fetch(`${supabaseUrl()}/rest/v1/${table}`, {
      method: "POST",
      headers: {
        apikey: publishableKey(),
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(row),
    });
    expect(response.ok, table).toBe(false);
  }
  expect(stored(id, reader)).toBe("");
  expect(comments(id)).toBe(1);
});

test("every width, language and theme: nothing is cut off, and movement is short or absent", async ({
  browser,
}) => {
  const { id, slug } = work();
  for (const kind of KINDS) react(id, user(), kind);
  comment(id, user("Placeholder Mira"), text("comment"));
  for (const [locale, colorScheme] of [
    ["en", "light"],
    ["ne", "dark"],
  ] as const) {
    // A reader each: this many choices in a minute come close to the reaction limit.
    const { page, close } = await open(browser, `/${locale}/works/${slug}`, user(), {
      colorScheme,
    });
    await expect(page.locator(".engage-emojis .reaction-emoji")).toHaveCount(3);
    // The first reader's reaction stays, so the second one meets one more.
    await expect(total(page)).toHaveText(locale === "en" ? "5" : "६");
    await expect(page.getByTestId("comments-count")).toHaveText(
      locale === "en" ? "1 comment" : "१ टिप्पणी",
    );
    for (const [at, width] of [320, 390, 430, 768, 1440].entries()) {
      const where = `${locale} ${width}`;
      await page.setViewportSize({ width, height: 844 });
      await page.getByTestId("choose-reaction").click();
      const floating = await box(picker(page));
      expect(floating.x, where).toBeGreaterThanOrEqual(0);
      expect(floating.x + floating.width, where).toBeLessThanOrEqual(width);
      await option(page, KINDS[(at + 2) % 5]!).click();
      await expect(like(page)).toHaveAccessibleName(NAMES[locale][(at + 2) % 5]!);
      // The name stays inside its half, clear of the arrow and the middle line.
      const half = await box(page.locator(".engage-half").first());
      const face = await box(like(page).locator(".engage-face"));
      const arrow = await box(page.getByTestId("choose-reaction").locator("svg"));
      expect(face.x, where).toBeGreaterThanOrEqual(half.x - 0.5);
      expect(face.x + face.width, where).toBeLessThanOrEqual(arrow.x + 1);
      expect(arrow.x + arrow.width, where).toBeLessThanOrEqual(half.x + half.width);
      // Emoji and arrow together stand in the middle of their half.
      const middle = (face.x + arrow.x + arrow.width) / 2 - (half.x + half.width / 2);
      expect(Math.abs(middle), where).toBeLessThan(10);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, where).toBeLessThanOrEqual(0);
      if (width === 390 || width === 1440) await scan(page, `${where} ${colorScheme}`);
    }
    await page.getByTestId("choose-reaction").click();
    const movement = () =>
      picker(page).evaluate((element) => {
        const style = getComputedStyle(element);
        const emoji = getComputedStyle(element.querySelector(".reaction-emoji")!);
        const seconds = (value: string) => Math.max(...value.split(",").map(parseFloat));
        return {
          name: style.animationName,
          longest: Math.max(seconds(style.animationDuration), seconds(emoji.transitionDuration)),
        };
      });
    expect((await movement()).longest).toBeLessThanOrEqual(0.2);
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
    expect((await movement()).name).toBe("none");
    await option(page, "loved").hover();
    await expect(option(page, "loved").locator(".reaction-emoji")).toHaveCSS("scale", "none");
    await close();
  }
});
