import { expect, test, type Page } from "@playwright/test";
import { ANSWERED } from "./answered";
import { fits, MailCapture, newReader, newWork, runJobs, scan, type Person } from "./readers";
import { answer, quote, signInWithCode, sql } from "./support";

/**
 * Notices, reports, decisions and appeals (owner, 2026-12-28) as people meet them: three fabricated
 * readers, a guest and the administrator on the LOCAL stack. The rules themselves are tested in the
 * database (supabase/tests/210, 230, 240). Emails go to a capture in this file.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const mail = new MailCapture();
let work = { id: "", slug: "", title: "" };
let ann: Person, ben: Person, cal: Person;
let studio: Page;
const WORDS = "Placeholder comment with words of its own (fabricated).";
const REPLY = "Placeholder reply, only for the page (fabricated).";
const HIDDEN = {
  en: "This comment is temporarily hidden while under review.",
  ne: "यो टिप्पणी समीक्षाका क्रममा अस्थायी रूपमा लुकाइएको छ।",
};

test.beforeAll(async ({ browser }) => {
  await mail.start();
  work = newWork("community");
  ann = await newReader(browser, "Placeholder Ann");
  ben = await newReader(browser, "Placeholder Ben");
  cal = await newReader(browser, "Placeholder Cal");
  // A comment is hidden at once only when somebody who is not new here says that it is serious.
  sql(
    `update public.profiles set created_at = now() - interval '2 days' where id = ${quote(cal.id)}`,
  );
  studio = await (await browser.newContext({ storageState: ANSWERED })).newPage();
});
test.afterAll(async () => {
  mail.stop();
  for (const person of [ann, ben, cal]) await person?.context.close();
  await studio?.context().close();
  sql(`delete from auth.users where id in (${[ann, ben, cal].map((p) => quote(p.id)).join()})`);
  sql(`delete from public.works where id = ${quote(work.id)}`);
});

const comments = (page: Page) => page.locator("[data-testid=comments][data-ready]");
const open = async (page: Page, locale = "en") => {
  await page.goto(`/${locale}/works/${work.slug}`);
  await expect(comments(page)).toBeVisible();
};
const one = (page: Page, text: string) =>
  comments(page).locator("article").filter({ hasText: text }).last();
async function write(page: Page, text: string) {
  const form = comments(page).getByTestId("comment-compose");
  await form.locator("textarea").fill(text);
  await form.getByRole("button", { name: "Post comment" }).click();
}
const status = (page: Page) => page.getByTestId("comment-status");
async function report(page: Page, text: string, category: string, serious = false) {
  await open(page);
  await one(page, text).locator('[data-act="report"]').click();
  await page.getByTestId("report-form").locator("select").selectOption({ label: category });
  if (serious) await page.getByTestId("report-form").getByRole("checkbox").check();
  await page.getByTestId("report-form").getByRole("button", { name: "Send report" }).click();
}
/** What a visitor without an account sees, with nothing kept from before. */
async function visitor(page: Page, locale = "en") {
  const guest = await page.context().browser()!.newContext({ storageState: ANSWERED });
  const answered = await (await guest.request.get(`/${locale}/works/${work.slug}`)).text();
  await guest.close();
  return answered;
}
const notices = (page: Page) => page.getByTestId("notifications").getByRole("listitem");

test("a reply: a dot, a notice, an email five minutes later without its words, and the way to it", async () => {
  await open(ann.page);
  await write(ann.page, WORDS);
  await expect(one(ann.page, WORDS)).toBeVisible();

  await open(ben.page);
  await one(ben.page, WORDS).locator('[data-act="reply"]').click();
  const field = one(ben.page, WORDS).getByTestId("comment-form");
  await field.locator("textarea").fill(REPLY);
  await field.getByRole("button", { name: "Post reply" }).click();
  // The form holds the same words until the reply is saved; only then it closes.
  await expect(field).toHaveCount(0);
  await expect(comments(ben.page).getByText(REPLY)).toBeVisible();

  await ann.page.goto("/en/account");
  await expect(ann.page.getByTestId("unread-dot").first()).toBeAttached();
  await ann.page.goto("/en/account/notifications");
  await expect(notices(ann.page)).toHaveCount(1);
  await expect(notices(ann.page)).toContainText(
    `Placeholder Ben replied to your comment on ${work.title}`,
  );
  await expect(notices(ann.page)).not.toContainText(REPLY);
  await scan(ann.page);
  await fits(ann.page);

  // Not yet: replies within five minutes come in one email.
  await runJobs();
  expect(mail.to(ann.email)).toHaveLength(0);
  sql(`update private.outbox set due_at = now() where user_id = ${quote(ann.id)}`);
  await runJobs();
  const letter = await mail.next(ann.email, /./);
  expect(letter.html + letter.text).not.toContain(REPLY);
  expect(letter.text).toContain("Placeholder Ben");
  await runJobs();
  expect(mail.to(ann.email)).toHaveLength(1);

  // The link in the email: to the reply itself, and it counts as read.
  await ann.page.goto(/https?:\S+\/reply\/\S+/.exec(letter.text)![0]);
  await expect(ann.page).toHaveURL(new RegExp(`/en/works/${work.slug}#comment-`));
  await expect(comments(ann.page).getByText(REPLY)).toBeInViewport();
  await ann.page.goto("/en/account/notifications");
  await expect(notices(ann.page).locator(".unread-dot")).toHaveCount(0);
  await notices(ann.page)
    .getByRole("button", { name: /Mark as unread/ })
    .click();
  await expect(notices(ann.page).locator(".unread-dot")).toHaveCount(1);
  await ann.page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(ann.page.getByText("Everything is read.")).toBeVisible();

  // Somebody else's link leads nowhere, and says nothing.
  const link = /\/en\/account\/notifications\/reply\/\S+/.exec(letter.text)![0];
  await cal.page.goto(link);
  await expect(cal.page.getByTestId("reply-gone")).toContainText(
    "This reply is no longer available.",
  );

  // Unsubscribing takes one press, without signing in; opening the link alone changes nothing.
  const stop = /https?:\S+\/reply-emails\?stop=\S+/.exec(letter.text)![0];
  const guest = await ann.context.browser()!.newContext({ storageState: ANSWERED });
  const page = await guest.newPage();
  const wanted = () =>
    sql(`select reply_emails from public.profile_settings where user_id = ${quote(ann.id)}`);
  await page.goto(stop);
  expect(wanted()).toBe("t");
  await scan(page);
  await page.getByTestId("stop").getByRole("button").click();
  await expect(page).toHaveURL(/done=1$/);
  expect(wanted()).toBe("f");
  await guest.close();
});

test("a report tells nobody who made it; a serious one hides the comment until the author looked", async () => {
  await report(ben.page, WORDS, "Spoilers");
  await expect(status(ben.page)).toContainText("Reported. Thank you.");
  expect(await visitor(ben.page)).toContain(WORDS);
  await report(cal.page, WORDS, "Threats or violence", true);
  await expect(status(cal.page)).toContainText("Reported. Thank you.");
  for (const locale of ["en", "ne"] as const) {
    const html = await visitor(cal.page, locale);
    expect(html).toContain(HIDDEN[locale]);
    expect(html).not.toContain(WORDS);
    // The replies to it stay.
    expect(html).toContain(REPLY);
  }

  await signInWithCode(studio);
  await studio.goto("/admin/moderation");
  await expect(studio.getByTestId("moderation-overview")).toContainText("Look at this first");
  await scan(studio);
  await fits(studio);
  await studio.goto("/admin/moderation?view=reports");
  const item = studio.getByTestId("comment-case").filter({ hasText: WORDS });
  await expect(item).toContainText("Hidden for now, waiting for you");
  await expect(item).toContainText("By Placeholder Ben");
  await scan(studio);
  await fits(studio);
  await item.getByRole("button", { name: "Make public" }).click();
  await expect(studio.getByTestId("comment-case").filter({ hasText: WORDS })).toHaveCount(0);
  expect(await visitor(studio)).toContain(WORDS);

  // Whoever reported it hears that it was looked at, on the site only.
  await ben.page.goto("/en/account/notifications");
  await expect(notices(ben.page).first()).toContainText("Your report was reviewed");
  await expect(notices(ben.page).first()).toContainText("The comment stays");
  await runJobs();
  expect(mail.to(ben.email)).toHaveLength(0);
  await ann.page.goto("/en/account/notifications");
  await expect(ann.page.locator("main")).not.toContainText(/report/i);
});

/** The author decides on Ann's page; every step asks first. */
async function decide(level: string, reason: string) {
  await studio.goto(`/admin/moderation/reader/${ann.id}`);
  const form = studio.locator("[data-testid=decide][data-ready]");
  await form.getByLabel("What happens").selectOption({ label: level });
  await form.getByLabel("What it is about").selectOption({ label: "Spam" });
  await form.locator("textarea").fill(reason);
  await form.getByRole("button", { name: "Decide" }).click();
  await answer(studio);
  await expect(studio.getByTestId("decision-case").first()).toContainText(reason);
}

test("a pause: refused comments, the notice, one appeal, its answer, and comments again", async () => {
  await studio.goto(`/admin/moderation/reader/${ann.id}`);
  await expect(studio.locator("#decide-level option")).toHaveCount(5);
  const levels = await studio.locator("#decide-level option").allInnerTexts();
  await scan(studio);
  await fits(studio);
  await decide(levels[1]!, "Placeholder reason one (fabricated).");

  await open(ann.page);
  await write(ann.page, "Placeholder comment while paused.");
  await expect(status(ann.page)).toContainText("You cannot comment for the moment.");
  await expect(comments(ann.page).locator("textarea").first()).toHaveValue(
    "Placeholder comment while paused.",
  );
  await status(ann.page).getByRole("link", { name: "Open your account" }).click();
  await ann.page.goto("/en/account/notifications");
  await ann.page
    .getByTestId("open-cases")
    .getByRole("link", { name: "Commenting paused for 24 hours" })
    .click();
  const notice = ann.page.getByTestId("decision");
  await expect(notice).toContainText("Placeholder reason one (fabricated).");
  await expect(notice.getByTestId("decision-state")).toContainText("Sydney time");
  await expect(notice.getByTestId("decision-state")).toContainText("You can still read and react.");
  await scan(ann.page);
  await fits(ann.page);
  const told = await mail.next(ann.email, /24 hours/);
  expect(told.text).toContain("Placeholder reason one (fabricated).");
  // Nobody else can open it.
  const address = ann.page.url();
  await cal.page.goto(address);
  await expect(cal.page.locator("h1")).toHaveText("Page not found");
  await expect(cal.page.locator("body")).not.toContainText("Placeholder reason one");

  // Sent without a connection: the words stay, and nothing is lost.
  await notice.getByText("Appeal decision", { exact: true }).click();
  const form = ann.page.locator("[data-testid=appeal-form][data-ready]");
  await form.locator("textarea").fill("Placeholder appeal (fabricated).");
  await ann.context.setOffline(true);
  await form.getByRole("button", { name: "Send appeal" }).click();
  await expect(form.locator("textarea")).toHaveValue("Placeholder appeal (fabricated).");
  await ann.context.setOffline(false);
  await form.getByRole("button", { name: "Send appeal" }).click();
  await expect(ann.page.getByTestId("appeal-sent")).toBeVisible();
  await expect(ann.page.getByTestId("appeal")).toContainText("Waiting for an answer.");
  await expect(ann.page.getByTestId("appeal-form")).toHaveCount(0);

  const decided = ann.page.url();
  // Leaving before the answer stays possible, and the page says first what becomes of the appeal.
  for (const [locale, title] of [
    ["ne", "तपाईंको पुनरवलोकन अनुरोधमाथि निर्णय हुन बाँकी छ"],
    ["en", "Your appeal has not been decided yet"],
  ] as const) {
    await ann.page.goto(`/${locale}/account/delete`);
    const effect = ann.page.getByTestId("delete-appeal");
    await expect(effect.getByRole("heading")).toHaveText(title);
    await expect(effect.getByRole("link")).toHaveAttribute("href", `/${locale}/help`);
    await expect(
      ann.page.locator("[data-testid=delete-account-form] [name=password]"),
    ).toBeVisible();
    await expect(ann.page.getByTestId("export-link")).toBeVisible();
    await scan(ann.page);
    await fits(ann.page);
  }
  // Only a permanent suspension keeps an address back, so nothing is said about one here.
  await expect(ann.page.getByTestId("delete-appeal")).not.toContainText("12 months");

  await studio.goto("/admin/moderation?view=appeals");
  const appeal = studio.locator("[data-testid=answer-appeal][data-ready]");
  await scan(studio);
  await fits(studio);
  await appeal.getByLabel("Overturn: it was wrong").check();
  await appeal.getByLabel("Answer to the reader").fill("Placeholder answer (fabricated).");
  await appeal.getByRole("button", { name: "Send the answer" }).click();
  await answer(studio);
  await expect(studio.getByText("No appeal is waiting.")).toBeVisible();

  await ann.page.goto(decided);
  await expect(ann.page.getByTestId("appeal")).toContainText("Placeholder answer (fabricated).");
  await ann.page.goto("/en/account/delete");
  await expect(ann.page.getByRole("heading", { level: 1 })).toHaveText("Delete your account?");
  await expect(ann.page.getByTestId("delete-appeal")).toHaveCount(0);
  await ann.page.goto(decided);
  await expect(ann.page.getByTestId("decision-state")).toContainText("reversed");
  await open(ann.page);
  await write(ann.page, "Placeholder comment after the pause.");
  await expect(one(ann.page, "Placeholder comment after the pause.")).toBeVisible();
});

test("a suspension: reading, the data and the way out stay; taking part does not", async () => {
  await studio.goto(`/admin/moderation/reader/${ann.id}`);
  await expect(studio.locator("#decide-level option")).toHaveCount(5);
  const levels = await studio.locator("#decide-level option").allInnerTexts();
  await decide(levels[3]!, "Placeholder reason two (fabricated).");

  await open(ann.page);
  await expect(ann.page.locator("h1")).toContainText(work.title);
  await write(ann.page, "Placeholder comment while suspended.");
  await expect(status(ann.page)).toContainText("Your account is suspended.");
  await ann.page.getByTestId("like").click();
  await expect(ann.page.getByTestId("reaction-error")).toContainText("Your account is suspended.");
  for (const path of ["privacy", "delete", "profile", "support"]) {
    expect((await ann.page.goto(`/en/account/${path}`))?.status(), path).toBe(200);
  }
  expect((await ann.page.request.get("/en/account/export")).status()).toBe(200);
  await ann.page.goto("/ne/account/notifications");
  await expect(ann.page.getByTestId("open-cases").getByRole("link")).toHaveCount(1);
  await scan(ann.page);

  // Taken back by the author: over at once, and the reader is told.
  await studio.reload();
  const decision = studio.getByTestId("decision-case").first();
  await decision.getByText("Change this decision").click();
  await decision.getByTestId("reverse").getByRole("button").click();
  await answer(studio);
  await expect(studio.getByTestId("decision-case").first()).toContainText("Reversed");
  await mail.next(ann.email, /reversed/i);
  await open(ann.page);
  await write(ann.page, "Placeholder comment after the suspension.");
  await expect(one(ann.page, "Placeholder comment after the suspension.")).toBeVisible();
});

test("removed by the author: its replies go too, and the reader's email leads to one sentence", async () => {
  await report(cal.page, REPLY, "Harassment or bullying");
  const reply = sql(
    `select id from public.comments where work_id = ${quote(work.id)} and body = ${quote(REPLY)}`,
  );
  await studio.goto("/admin/comments");
  const item = studio.getByTestId("moderation-comment").filter({ hasText: WORDS }).first();
  await item.getByRole("button", { name: "Remove" }).click();
  await answer(studio);
  await expect(studio.getByText(WORDS)).toHaveCount(0);
  const html = await visitor(studio);
  expect(html).not.toContain(WORDS);
  expect(html).not.toContain(REPLY);
  await ann.page.goto(`/en/account/notifications/reply/${reply}`);
  await expect(ann.page.getByTestId("reply-gone")).toBeVisible();
  await studio.goto("/admin/moderation?view=reports");
  await expect(studio.getByTestId("comment-case")).toHaveCount(0);
});

test("the Studio's Moderation, Support and Policies are the administrator's alone", async () => {
  for (const path of ["moderation", `moderation/reader/${ann.id}`, "support", "policies"]) {
    await cal.page.goto(`/admin/${path}`);
    await expect(cal.page, path).toHaveURL(/\/admin\/login/);
    await expect(cal.page.locator("body")).not.toContainText("Placeholder Ann");
  }
});
