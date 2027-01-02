import { expect, test, type Page } from "@playwright/test";
import { ANSWERED } from "./answered";
import { fits, newReader, newWork, scan, type Person } from "./readers";
import { answer, quote, signInWithCode, sql } from "./support";

/**
 * What stays of a conversation (owner, 2026-12-30, decisions 16 and 18): when a reader deletes a
 * comment or their account, other readers' replies stay under one neutral sentence; when the author
 * removes a comment for good, its replies go too. Fabricated readers on the LOCAL stack.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const GONE = { en: "This comment is no longer available.", ne: "यो टिप्पणी अब उपलब्ध छैन।" };
const FIRST = "Placeholder comment one (fabricated).";
const SECOND = "Placeholder comment two (fabricated).";
const THIRD = "Placeholder comment three (fabricated).";
const LONELY = "Placeholder comment nobody answers (fabricated).";
const answerTo = (text: string) => `Placeholder answer to: ${text}`;
const PASSWORD = "Placeholder123Aa";

let work = { id: "", slug: "", title: "" };
let ann: Person, ben: Person;
let guest: Page;

const thread = (page: Page) => page.getByTestId("comments");
const ready = (page: Page) => page.locator("[data-testid=comments][data-ready]");
const open = async (page: Page, locale = "en") => {
  await page.goto(`/${locale}/works/${work.slug}`);
  await expect(ready(page)).toBeVisible();
  // Only the newest three are shown at first.
  const more = page.locator("[data-testid=comments-more]:not([open]) > summary");
  if (await more.count()) await more.click();
};
/** The article whose own words these are, not one with an answer to them inside. */
const article = (page: Page, text: string) =>
  ready(page)
    .locator("article")
    .filter({ has: page.getByText(text, { exact: true }) })
    .last();
const add = (person: Person, body: string, parent?: string) =>
  sql(
    `insert into public.comments (work_id, user_id, parent_id, body, status)
     values (${quote(work.id)}, ${quote(person.id)}, ${parent ? quote(parent) : "null"}, ${quote(body)}, 'approved')
     returning id`,
  ).split("\n")[0]!;

test.beforeAll(async ({ browser }) => {
  work = newWork("left-threads");
  ann = await newReader(browser, "Placeholder Leaving");
  ben = await newReader(browser, "Placeholder Staying");
  for (const text of [FIRST, SECOND, THIRD]) add(ben, answerTo(text), add(ann, text));
  add(ann, LONELY);
  guest = await (await browser.newContext({ storageState: ANSWERED })).newPage();
});
test.afterAll(async () => {
  await ann?.context.close();
  await ben?.context.close();
  await guest?.context().close();
  sql(`delete from auth.users where id in (${quote(ann.id)}, ${quote(ben.id)})`);
  sql(`delete from public.works where id = ${quote(work.id)}`);
});

test("a reader deletes one comment: the reply stays under a neutral sentence, in both languages", async () => {
  await open(ann.page);
  const mine = article(ann.page, FIRST);
  await mine.getByRole("button", { name: "Delete" }).click();
  expect(await answer(ann.page)).toContain("Replies written by other readers stay.");
  await expect(ready(ann.page).getByText(FIRST, { exact: true })).toHaveCount(0);
  await expect(ready(ann.page).getByText(answerTo(FIRST))).toBeVisible();
  await expect(ready(ann.page).getByText(GONE.en)).toBeVisible();

  for (const locale of ["en", "ne"] as const) {
    await open(guest, locale);
    const place = thread(guest).getByTestId("comment-hidden").filter({ hasText: GONE[locale] });
    await expect(place).toHaveCount(1);
    // Nothing of the writer, and nothing to press.
    await expect(place.getByRole("button")).toHaveCount(0);
    await expect(place).not.toContainText("Placeholder Leaving");
    await expect(thread(guest).getByText(answerTo(FIRST))).toBeVisible();
    await expect(thread(guest).getByText(FIRST, { exact: true })).toHaveCount(0);
    await scan(guest);
    await fits(guest);
  }
  // A reply whose comment is gone cannot be answered: there is one level only.
  await open(ben.page);
  await expect(
    article(ben.page, answerTo(FIRST)).getByRole("button", { name: "Reply" }),
  ).toHaveCount(0);
});

test("the last reply goes too: no sentence is left over", async () => {
  await open(ben.page);
  await article(ben.page, answerTo(FIRST)).getByRole("button", { name: "Delete" }).click();
  await answer(ben.page);
  await expect(ready(ben.page).getByText(answerTo(FIRST))).toHaveCount(0);
  await expect(ready(ben.page).getByText(GONE.en)).toHaveCount(0);
  await open(guest);
  await expect(thread(guest).getByText(GONE.en)).toHaveCount(0);
});

test("the author removes a comment for good: its replies go as well", async ({ browser }) => {
  const studio = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  await signInWithCode(studio);
  await studio.goto("/admin/comments");
  await studio
    .getByTestId("moderation-comment")
    .filter({ hasText: SECOND })
    .filter({ hasNotText: answerTo(SECOND) })
    .first()
    .getByRole("button", { name: "Remove" })
    .click();
  await answer(studio);
  await expect(studio.getByText(SECOND, { exact: true })).toHaveCount(0);
  await studio.context().close();
  await open(guest);
  await expect(thread(guest).getByText(SECOND)).toHaveCount(0);
  await expect(thread(guest).getByText(GONE.en)).toHaveCount(0);
  expect(sql(`select count(*) from public.comments where body = ${quote(answerTo(SECOND))}`)).toBe(
    "0",
  );
});

test("a reader deletes their account: only what others wrote stays", async () => {
  // The password newReader gave this person is not known here.
  sql(
    `update auth.users set encrypted_password = extensions.crypt(${quote(PASSWORD)}, extensions.gen_salt('bf'))
     where id = ${quote(ann.id)}`,
  );
  await ann.page.goto("/en/account/delete");
  const form = ann.page.locator("[data-testid=delete-account-form][data-ready]");
  await form.locator("[name=password]").fill(PASSWORD);
  await form.getByRole("button", { name: "Permanently delete my account" }).click();
  await expect(ann.page).toHaveURL(/\/en#account-deleted$/);

  await open(guest);
  await expect(thread(guest)).not.toContainText("Placeholder Leaving");
  await expect(thread(guest)).not.toContainText(LONELY);
  await expect(thread(guest).getByText(THIRD, { exact: true })).toHaveCount(0);
  await expect(thread(guest).getByText(answerTo(THIRD))).toBeVisible();
  await expect(thread(guest).getByText(GONE.en)).toHaveCount(1);
  // The database keeps no more of it than the place and the time.
  expect(sql(`select count(*) from public.comments where user_id = ${quote(ann.id)}`)).toBe("0");
  expect(sql(`select count(*) from private.comment_gaps where work_id = ${quote(work.id)}`)).toBe(
    "1",
  );
});
