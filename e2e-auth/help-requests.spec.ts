import sharp from "sharp";
import { expect, test, type Page } from "@playwright/test";
import { ANSWERED } from "./answered";
import { fits, MailCapture, newReader, runJobs, scan } from "./readers";
import { answer, quote, signInWithCode, sql } from "./support";

/**
 * Help & Support from both sides (owner, 2026-12-28): a guest and a reader write, the administrator
 * answers in the Studio. LOCAL stack, fabricated people and pictures, emails to a capture here.
 * The rules: supabase/tests/250_support.test.sql; the page without the database: e2e/help.spec.ts.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const mail = new MailCapture();
const run = Date.now();
const GUEST = `e2e-guest-${run}@example.org`;
const REF = /^GAU-\d{4}-\d{5}$/;
const refs: string[] = [];

test.beforeAll(() => mail.start());
test.afterAll(() => {
  mail.stop();
  if (refs.length > 0)
    sql(`delete from private.support_requests where ref in (${refs.map(quote).join()})`);
});

const form = (page: Page) => page.locator("[data-testid=help-form][data-ready]");
const reference = async (page: Page) => {
  const ref = await page.getByTestId("help-reference").innerText();
  expect(ref).toMatch(REF);
  refs.push(ref);
  return ref;
};
const picture = async (color: string) => ({
  name: "Placeholder picture.png",
  mimeType: "image/png",
  buffer: await sharp({ create: { width: 640, height: 360, channels: 3, background: color } })
    .png()
    .toBuffer(),
});

test("a guest: a number, an email, their own link, an answer, writing back, and a way out", async ({
  browser,
}) => {
  const guest = await browser.newContext({ storageState: ANSWERED });
  const page = await guest.newPage();
  const studio = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  await page.goto("/en/help?about=privacy");
  await expect(form(page).getByRole("combobox")).toHaveValue("privacy");
  const words = `Placeholder request ${run}. <b>No markup</b>`;
  await form(page).getByLabel("Email for a reply").fill(GUEST);
  await form(page).getByLabel("What happened?").fill(words);
  await form(page)
    .locator("input[type=file]")
    .setInputFiles([await picture("#884422")]);
  await expect(form(page).getByTestId("pictures").getByRole("listitem")).toHaveCount(1);
  await scan(page);
  await form(page).getByRole("button", { name: "Send request" }).click();
  await expect(page.getByTestId("help-sent")).toContainText("Your request has been received.");
  await expect(page.getByTestId("help-sent")).toContainText(
    "We aim to respond within 3–5 business days.",
  );
  await expect(page.getByTestId("help-mail")).toHaveText(
    "We have sent you a confirmation by email.",
  );
  const ref = await reference(page);
  await scan(page);
  await fits(page);

  const letter = await mail.next(GUEST, new RegExp(ref));
  expect(letter.html + letter.text).not.toContain("Placeholder request");
  expect(letter.text).toContain(ref);

  // The email's link opens the request in a browser that has never seen it, and leaves the address.
  const link = /https?:\S+\/help\/request\S*/.exec(letter.text)![0];
  const other = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  await other.goto(link);
  await expect(other).toHaveURL(/\/en\/help\/request$/);
  await expect(other.getByTestId("conversation")).toContainText(words);
  await expect(other.getByTestId("request-status")).toHaveText("Submitted");
  const shown = other.getByTestId("conversation").getByRole("img");
  await expect(shown).toHaveCount(1);
  const file = await other.request.get((await shown.getAttribute("src"))!);
  expect([file.status(), file.headers()["content-type"]]).toEqual([200, "image/webp"]);
  expect(file.headers()["cache-control"]).toMatch(/private/);
  await scan(other);
  await fits(other);
  // Without the key, the same addresses give nothing.
  const stranger = await browser.newContext({ storageState: ANSWERED });
  expect((await stranger.request.get((await shown.getAttribute("src"))!)).status()).toBe(404);
  const nothing = await stranger.newPage();
  await nothing.goto("/en/help/request");
  await expect(nothing.getByTestId("link-over")).toBeVisible();
  await scan(nothing);
  await stranger.close();

  // The Studio.
  await signInWithCode(studio);
  await studio.goto("/admin/support");
  await studio
    .getByTestId("request-row")
    .filter({ hasText: ref })
    .getByRole("link")
    .first()
    .click();
  await expect(studio.getByTestId("support-case")).toContainText(`Guest: ${GUEST}`);
  await expect(studio.getByTestId("conversation").getByRole("img")).toHaveCount(1);
  await scan(studio);
  await fits(studio);
  const reply = studio.locator("[data-testid=answer-request][data-ready]");
  await reply.getByLabel("Your answer").fill("Placeholder answer one (fabricated).");
  await reply.getByRole("button", { name: "Send the answer" }).click();
  await expect(studio.getByTestId("case-status")).toHaveText("Awaiting the reader");
  await runJobs();
  await expect.poll(() => mail.to(GUEST).length, { timeout: 20_000 }).toBe(2);
  const told = mail.to(GUEST)[1]!;
  expect(told.html + told.text).not.toContain("Placeholder answer one");

  // Writing back, with a connection that fails first.
  await other.goto(/https?:\S+\/help\/request\S*/.exec(told.text)![0]);
  await expect(other.getByTestId("request-status")).toHaveText("Awaiting your response");
  const back = other.locator("[data-testid=reply-form][data-ready]");
  await back.locator("textarea").fill("Placeholder message two (fabricated).");
  await other.context().setOffline(true);
  await back.getByRole("button", { name: "Send" }).click();
  await expect(back.locator("textarea")).toHaveValue("Placeholder message two (fabricated).");
  await other.context().setOffline(false);
  await back.getByRole("button", { name: "Send" }).click();
  await expect(other.getByTestId("conversation")).toContainText("Placeholder message two");
  await expect(other.getByTestId("request-status")).toHaveText("Under review");

  // On a shared device: closed here, opened again with the email's link.
  await other.getByRole("button", { name: "Close this request on this device" }).click();
  await other.waitForURL("**/en/help");
  await other.goto("/en/help/request");
  await expect(other.getByTestId("link-over")).toBeVisible();
  await other.goto(/https?:\S+\/help\/request\S*/.exec(told.text)![0]);

  // Resolved, and opened again within 14 days; closed after them.
  await studio.reload();
  const change = studio.locator("[data-testid=change-request][data-ready]");
  await change.getByLabel("Status").selectOption({ label: "Resolved" });
  await change.getByRole("button", { name: "Save" }).click();
  await expect(studio.getByTestId("case-status")).toHaveText("Resolved");
  await other.reload();
  await expect(other.locator(".request-state")).toContainText("you can write back until");
  await back.locator("textarea").fill("Placeholder message three (fabricated).");
  await back.getByRole("button", { name: "Reopen and send" }).click();
  await expect(other.getByTestId("request-status")).not.toHaveText("Resolved");
  await studio.reload();
  await change.getByLabel("Status").selectOption({ label: "Resolved" });
  await change.getByRole("button", { name: "Save" }).click();
  await expect(studio.getByTestId("case-status")).toHaveText("Resolved");
  sql(
    `update private.support_requests set resolved_at = now() - interval '15 days' where ref = ${quote(ref)}`,
  );
  await other.reload();
  // The link ends with the request; the administrator still sees it as closed.
  await expect(other.getByTestId("link-over")).toBeVisible();
  await studio.reload();
  await expect(studio.getByTestId("case-status")).toHaveText("Closed");
  for (const one of [page, other, studio]) await one.context().close();
});

test("a reader: no address asked, the request in their account, hidden and shown again", async ({
  browser,
}) => {
  const { page, context, email } = await newReader(browser);
  const stranger = await newReader(browser);
  await page.goto("/ne/help");
  await expect(form(page).locator("input[type=email]")).toHaveCount(0);
  await scan(page);
  await form(page).locator("textarea").fill(`नमुना अनुरोध ${run}`);
  await form(page).locator("button[type=submit]").click();
  const ref = await reference(page);
  await mail.next(email, new RegExp(ref));
  await page.goto("/en/account/support");
  await expect(page.getByTestId("requests").getByRole("listitem")).toHaveCount(1);
  await scan(page);
  await fits(page);
  await page.getByTestId("requests").getByRole("link").first().click();
  await expect(page.getByTestId("request-facts")).toContainText(ref);
  await scan(page);
  await fits(page);
  // Another reader's request is not there.
  await stranger.page.goto(page.url());
  await expect(stranger.page.locator("h1")).toHaveText("Page not found");
  expect(await stranger.page.locator("body").innerText()).not.toContain(ref);

  // Only what is settled can be put away.
  await page.goto("/en/account/support");
  await expect(page.getByRole("button", { name: /^Hide/ })).toHaveCount(0);
  const settle = (status: string, at: string) =>
    sql(
      `update private.support_requests set status = ${quote(status)}, resolved_at = ${at} where ref = ${quote(ref)}`,
    );
  settle("resolved", "now()");
  await page.reload();
  await page.getByRole("button", { name: /^Hide/ }).click();
  await expect(page.getByTestId("support-empty")).toBeVisible();
  await page.getByRole("link", { name: "Show hidden requests" }).click();
  await page.getByRole("button", { name: /^Show again/ }).click();
  await page.goto("/en/account/support");
  await expect(page.getByTestId("requests").getByRole("listitem")).toHaveCount(1);

  settle("submitted", "null");

  // The same words again within ten minutes: the same request.
  await page.goto("/ne/help");
  await form(page).locator("textarea").fill(`नमुना अनुरोध ${run}`);
  await form(page).locator("button[type=submit]").click();
  await expect(page.getByTestId("help-reference")).toHaveText(ref);
  await expect(page.getByTestId("help-mail")).toHaveCount(0);

  // Five in an hour; the sixth keeps its words and says why.
  for (let index = 2; index <= 6; index++) {
    await page.goto("/en/help");
    await form(page).locator("textarea").fill(`Placeholder request number ${index} (fabricated).`);
    await form(page).locator("button[type=submit]").click();
    if (index <= 5) await reference(page);
  }
  await expect(page.getByTestId("help-message")).toContainText("wait an hour");
  await expect(form(page).locator("textarea")).toHaveValue(
    "Placeholder request number 6 (fabricated).",
  );

  // The session ends while the page is open: no guest's request, and nothing typed is lost.
  sql("delete from private.support_events");
  await context.clearCookies();
  await form(page).locator("button[type=submit]").click();
  await expect(page.getByTestId("help-message")).toContainText(/sign-in|sign in/i);
  await expect(form(page).locator("textarea")).toHaveValue(
    "Placeholder request number 6 (fabricated).",
  );
  await context.close();
  await stranger.context.close();
});

test("a request without news: pointed out after 30, 60 and 90 days, closed only by the administrator", async ({
  browser,
}) => {
  const ref = refs[1]!;
  const studio = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  const later = (days: number) =>
    sql(
      `update private.support_requests set last_at = last_at - interval '${days} days', reviewed_at = reviewed_at - interval '${days} days' where ref = ${quote(ref)}`,
    );
  const status = () => sql(`select status from private.support_requests where ref = ${quote(ref)}`);
  const row = studio.getByTestId("request-row").filter({ hasText: ref });
  const review = studio.getByTestId("quiet-review");
  const keep = async () => {
    await review
      .locator("[data-testid=keep-open][data-ready]")
      .getByRole("button", { name: "I have looked at it: keep it open" })
      .click();
    await expect(review).toHaveCount(0);
    expect(status()).toBe("submitted");
  };
  sql(
    `update private.support_requests set last_at = now() - interval '29 days' where ref = ${quote(ref)}`,
  );
  await signInWithCode(studio);
  await studio.goto("/admin/support?view=quiet");
  await expect(studio.getByRole("heading", { name: "Support" })).toBeVisible();
  await expect(row).toHaveCount(0);

  // 30 days: a reminder. Looking at it puts it away, and it stays open.
  later(1);
  await studio.goto("/admin/support");
  await studio
    .getByTestId("quiet-requests")
    .getByRole("link", { name: /30 days/ })
    .click();
  await expect(studio).toHaveURL(/view=quiet&quiet=30$/);
  await expect(row.getByTestId("quiet")).toHaveText("30 days without news. Reminder");
  await scan(studio);
  await fits(studio);
  await row.getByRole("link").first().click();
  await expect(review.getByRole("heading")).toHaveText("30 days without news. Reminder");
  await expect(review.getByRole("button", { name: "Close the request" })).toHaveCount(0);
  await scan(studio);
  await keep();

  // 60: a review.
  later(30);
  await studio.reload();
  await expect(review.getByRole("heading")).toContainText("60 days without news. Review it");
  await keep();

  // 90: the decision. A message that comes meanwhile is not closed over.
  later(30);
  await studio.goto("/admin/support?view=quiet&quiet=90");
  await expect(row.getByTestId("quiet")).toContainText("90 days without news. Decide");
  await row.getByRole("link").first().click();
  const close = async () => {
    await review
      .locator("[data-testid=close-quiet][data-ready]")
      .getByRole("button", { name: "Close the request" })
      .click();
    await answer(studio);
  };
  await scan(studio);
  await fits(studio);
  await expect(review).toBeVisible();
  sql(`update private.support_requests set last_at = now() where ref = ${quote(ref)}`);
  await close();
  await expect(review.getByRole("alert")).toContainText("perhaps a new message");
  expect(status()).toBe("submitted");
  later(95);
  await studio.reload();
  await close();
  await expect(studio.getByTestId("case-status")).toHaveText("Resolved");
  await expect(review).toHaveCount(0);
  expect(status()).toBe("resolved");
  await studio.context().close();
});

test("a privacy request: pointed out after 7, 14 and 21 days, more urgent each time, never closed by time", async ({
  browser,
}) => {
  const ref = refs[1]!;
  const studio = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  const since = (days: number) => {
    // Two commands: the first may open the request again, which starts its days anew.
    sql(
      `update private.support_requests set category = 'privacy', priority = 'normal', status = 'review',
         resolved_at = null, closed_at = null, reviewed_at = reviewed_at - interval '7 days'
       where ref = ${quote(ref)}`,
    );
    sql(
      `update private.support_requests set open_since = now() - interval '${days} days', last_at = now() where ref = ${quote(ref)}`,
    );
  };
  const row = studio.getByTestId("request-row").filter({ hasText: ref });
  const review = studio.getByTestId("quiet-review");
  await signInWithCode(studio);
  for (const [days, said, priority] of [
    [7, "7 days since it arrived. First reminder", "Normal"],
    [14, "14 days since it arrived. High priority: answer it", "High"],
    [21, "21 days since it arrived. Urgent: answer it now", "Urgent"],
  ] as const) {
    since(days);
    await studio.goto("/admin/support");
    await studio
      .getByTestId("quiet-requests")
      .getByRole("link", { name: new RegExp(`Privacy: ${days} days`) })
      .click();
    await expect(row.getByTestId("quiet")).toContainText(said);
    await expect(row).toContainText(priority);
    await row.getByRole("link").first().click();
    await expect(review.getByRole("heading")).toHaveText(said);
    await expect(review).toContainText("A law may set an earlier date");
    await expect(review.getByRole("button", { name: "Close the request" })).toHaveCount(0);
    if (days === 21) await scan(studio);
    await review
      .locator("[data-testid=keep-open][data-ready]")
      .getByRole("button", { name: "I have looked at it: keep it open" })
      .click();
    await expect(review).toHaveCount(0);
  }
  expect(sql(`select status from private.support_requests where ref = ${quote(ref)}`)).toBe(
    "review",
  );
  await studio.context().close();
});

test("the administrator deletes a request: gone for everybody", async ({ browser }) => {
  const studio = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  await signInWithCode(studio);
  await studio.goto(`/admin/support?view=all&find=${refs.at(-1)}`);
  await scan(studio);
  await fits(studio);
  await studio.getByTestId("request-row").getByRole("link").first().click();
  await studio.getByText("Delete this request", { exact: true }).click();
  await studio.getByRole("button", { name: "Delete the request" }).click();
  await answer(studio);
  await expect(studio).toHaveURL(/\/admin\/support/);
  expect(
    sql(`select count(*) from private.support_requests where ref = ${quote(refs.at(-1)!)}`),
  ).toBe("0");
  await studio.context().close();
});
