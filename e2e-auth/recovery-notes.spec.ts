import { expect, test, type Page } from "@playwright/test";
import { newReader, newWork, runJobs, scan, type Person } from "./readers";
import { place } from "./recovery-place";
import { quote, sql } from "./support";

/**
 * RECOVER-03 as a reader meets it: what they delete is known in the recovery system before they are
 * told; when that takes longer, it is deleted all the same and they are told so in the owner's words
 * (2026-12-31). Fabricated readers on the LOCAL stack, and a stand-in for the place outside.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);
const LATER = "It may take a few minutes for this change to be recorded in our recovery system.";
const PASSWORD = `Placeholder${Date.now() % 1000}Aa`;
const WORDS = "Placeholder comment to be deleted (fabricated).";

let work = { id: "", slug: "", title: "" };
let ann: Person;
test.beforeAll(async ({ browser }) => {
  work = newWork("recovery-notes");
  ann = await newReader(browser, "Placeholder Ann");
});
test.beforeEach(() => place.up());
test.afterAll(async () => {
  await place.up();
  await ann?.context.close();
  sql(`delete from auth.users where id = ${quote(ann.id)}`);
  sql(`delete from public.works where id = ${quote(work.id)}`);
});

const comments = (page: Page) => page.locator("[data-testid=comments][data-ready]");
async function writeAndDelete(page: Page) {
  await page.goto(`/en/works/${work.slug}`);
  await comments(page).getByTestId("comment-compose").locator("textarea").fill(WORDS);
  await comments(page).getByRole("button", { name: "Post comment" }).click();
  const own = comments(page).locator("article").filter({ hasText: WORDS });
  await expect(own).toHaveCount(1);
  await own.getByRole("button", { name: "Delete" }).click();
  await page.getByTestId("confirm-yes").click();
  await expect(own).toHaveCount(0);
}
const left = () =>
  sql(
    `select (select count(*) from public.comments where work_id = ${quote(work.id)}) || ' ' ||
            (select count(*) from private.open_deletions())`,
  );

test("a deleted comment is recorded outside before the reader is told", async () => {
  const before = await place.notes();
  await writeAndDelete(ann.page);
  await expect(ann.page.getByTestId("comment-status")).toHaveText("Comment deleted.");
  expect(await place.notes()).toBeGreaterThan(before);
  expect(left()).toBe("0 0");
});

test("the recovery system does not answer: deleted all the same, said truthfully, caught up later", async () => {
  await place.down();
  const before = await place.notes();
  await writeAndDelete(ann.page);
  const status = ann.page.getByTestId("comment-status");
  await expect(status).toHaveText(`Deleted. ${LATER}`);
  await expect(status).toBeFocused();
  expect(left()).toBe("0 1");
  await ann.page.reload();
  await expect(comments(ann.page)).toBeVisible();
  await expect(ann.page.getByText(WORDS)).toHaveCount(0);
  // The regular job, a minute later.
  await place.up();
  await runJobs();
  expect(left()).toBe("0 0");
  expect(await place.notes()).toBeGreaterThan(before);
});

test("a reaction that is taken back says the same, and only then", async () => {
  const { page } = ann;
  await page.goto(`/en/works/${work.slug}`);
  const like = page.locator("[data-testid=reactions][data-ready]").getByTestId("like");
  const said = page.getByTestId("reaction-error");
  // Until the page knows who is signed in, the same place holds the guests' button, which opens the invitation.
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await like.click();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() => sql(`select count(*) from public.reactions where work_id = ${quote(work.id)}`))
    .toBe("1");
  await expect(said).toBeEmpty();
  await place.down();
  await like.click();
  await expect(said).toHaveText(`Deleted. ${LATER}`);
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await place.up();
  // The next choice clears it.
  await like.click();
  await expect(said).toBeEmpty();
});

test("a deleted account: gone, and the home page says that the record follows", async ({
  browser,
}) => {
  const leaving = await newReader(browser, "Placeholder leaving", { password: PASSWORD });
  const { page } = leaving;
  await place.down();
  await page.goto("/en/account/delete");
  const form = page
    .locator("[data-testid=delete-account-form][data-ready]")
    .filter({ visible: true });
  await form.locator("[name=password]").fill(PASSWORD);
  await form.locator("[name=password]").press("Enter");
  await expect(page).toHaveURL(/\/en#account-deleted-late$/);
  await expect(page.getByText(`Your account has been deleted. ${LATER}`)).toBeInViewport();
  await expect(page.locator("#account-deleted")).toBeHidden();
  expect(sql(`select count(*) from auth.users where id = ${quote(leaving.id)}`)).toBe("0");
  await scan(page);
  // In Nepali, the same.
  await page.goto("/ne#account-deleted-late");
  await expect(page.getByText(/जगेडा प्रणालीमा दर्ता हुन केही मिनेट/)).toBeVisible();
  await leaving.context.close();
});
