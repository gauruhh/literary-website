import { expect, test, type Page } from "@playwright/test";
import { ANSWERED } from "./answered";
import { fits, MailCapture, newReader, scan, type Person } from "./readers";
import { answer, passwordToken, quote, signInWithCode, sql } from "./support";

/**
 * After a permanently suspended account was deleted, its address cannot register again (owner,
 * 2026-12-30, decisions 14 and 19), and nobody learns that from the form. The Studio's own record
 * of backups (decision 5) is looked at on the way. LOCAL stack, a key made for this test only.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const mail = new MailCapture();
const PASSWORD = "Placeholder123Aa";
let reader: Person;
let studio: Page;
const dropKey = () => sql("delete from vault.secrets where name = 'email_mark_key'");
const accounts = () => sql(`select count(*) from auth.users where email = ${quote(reader.email)}`);

test.beforeAll(async ({ browser }) => {
  await mail.start();
  dropKey();
  sql(
    "select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'email_mark_key')",
  );
  reader = await newReader(browser, "Placeholder Suspended");
  studio = await (await browser.newContext({ storageState: ANSWERED })).newPage();
});
test.afterAll(async () => {
  mail.stop();
  dropKey();
  sql("delete from private.barred_emails");
  sql("delete from private.backup_log");
  sql(`delete from auth.users where email = ${quote(reader.email)}`);
  await reader?.context.close();
  await studio?.context().close();
});

/** Registers through the form and gives the answer. */
async function register(page: Page, email: string) {
  await page.goto("/en/account/sign-up");
  const form = page.locator("form[data-ready]");
  await form.locator('input[name="displayName"]').fill("Placeholder Again");
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="password"]').fill(PASSWORD);
  await form.locator('input[name="age"]').check();
  await form.locator('button[type="submit"]').click();
  const message = page.getByTestId("account-message").filter({ visible: true });
  await expect(message).toHaveText(/Check your email/);
  return message.textContent();
}

test("suspended for good, then deleted: registering again answers as always and makes nothing", async ({
  browser,
}) => {
  sql(
    `insert into public.account_decisions (user_id, level, category, reason)
     values (${quote(reader.id)}, 5, 'spam', 'Placeholder reason')`,
  );
  sql(
    `update auth.users set encrypted_password = extensions.crypt(${quote(PASSWORD)}, extensions.gen_salt('bf'))
     where id = ${quote(reader.id)}`,
  );
  await reader.page.goto("/en/account/delete");
  const form = reader.page.locator("[data-testid=delete-account-form][data-ready]");
  await form.locator("[name=password]").fill(PASSWORD);
  await form.getByRole("button", { name: "Permanently delete my account" }).click();
  await expect(reader.page).toHaveURL(/\/en#account-deleted$/);
  // What is kept is not the address.
  expect(sql("select count(*) from private.barred_emails")).toBe("1");
  expect(sql("select b::text from private.barred_emails b")).not.toContain("example.com");

  const page = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  const refused = await register(page, reader.email);
  const other = `e2e-other-${Date.now()}@example.com`;
  expect(await register(page, other)).toBe(refused);
  sql(`delete from auth.users where email = ${quote(other)}`);
  expect(accounts()).toBe("0");
  // Only the owner of the mailbox is told, once a day at most.
  const letter = await mail.next(reader.email, /^Your registration request at Gauruh$/);
  // The owner's neutral words (2026-12-30): neither the reason nor that an account ever existed.
  expect(letter.text).toContain("We couldn’t complete your registration request.");
  expect(letter.text + letter.html).not.toMatch(/suspend|permanent|already|exist/i);
  expect(letter.text).toContain("/en/help");
  await register(page, reader.email);
  await page.waitForTimeout(1500);
  expect(mail.to(reader.email)).toHaveLength(1);
  await page.context().close();
});

test("the Studio says how many are kept back, and allows an address again", async ({ browser }) => {
  await signInWithCode(studio);
  await studio.goto("/admin/moderation?view=restrictions");
  const part = studio.getByTestId("kept-back");
  await expect(part).toContainText("One address is kept back now.");
  await expect(part).not.toContainText(reader.email);
  await scan(studio);
  await fits(studio);
  const form = part.locator("[data-testid=allow-email][data-ready]");
  await form.getByLabel("Email address").fill(reader.email);
  await form.getByRole("button", { name: "Allow this address again" }).click();
  await expect(form.getByRole("status")).toHaveText("This address can register again.");
  await expect(part).toContainText("0 addresses are kept back now.");

  const page = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  await register(page, reader.email);
  expect(accounts()).toBe("1");
  // The confirmed age goes with the new account, with the time; no birth date is asked for.
  expect(
    sql(
      `select s.age_declared || ' ' || (s.age_declared_at > now() - interval '5 minutes')
       from public.profile_settings s join auth.users u on u.id = s.user_id
       where u.email = ${quote(reader.email)}`,
    ),
  ).toBe("13 true");
  sql(`update auth.users set email_confirmed_at = now() where email = ${quote(reader.email)}`);
  expect(await passwordToken(reader.email, PASSWORD)).toBeTruthy();
  await page.context().close();
});

test("without the key nothing is kept back, and the Studio says so", async () => {
  dropKey();
  await studio.goto("/admin/moderation?view=restrictions");
  await expect(studio.getByTestId("kept-back")).toContainText("Switched off");
  await expect(studio.getByTestId("allow-email")).toHaveCount(0);
});

test("the dashboard warns about missing backups and keeps the list of own copies", async () => {
  sql("delete from private.backup_log");
  await studio.goto("/admin");
  const warnings = studio.getByTestId("backup-warnings");
  await expect(warnings).toContainText("No automatic backup has been recorded yet.");
  await expect(warnings).toContainText("No backup copy of your own is recorded.");
  await scan(studio);
  await fits(studio);

  // Last night's backup, and a copy of 100 days ago that is the only one: it stays.
  sql("select private.note_backup(now() - interval '3 hours')");
  sql(
    "insert into private.backup_log (kind, made_at, noted_at) values ('personal', now() - interval '100 days', now() - interval '99 days')",
  );
  await studio.reload();
  await expect(warnings).not.toContainText("automatic backup");
  await expect(warnings).toContainText("keep the old one until then");
  const copies = studio.getByTestId("backup-copies").getByRole("listitem");
  await expect(copies).toHaveCount(1);
  await expect(copies.getByRole("button")).toHaveCount(0);

  const form = studio.locator("[data-testid=note-copy][data-ready]");
  await form.getByLabel("Day the backup was made").fill(new Date().toISOString().slice(0, 10));
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Record this copy" }).click();
  await expect(copies).toHaveCount(2);
  await expect(copies.first()).toContainText("newest, keep it");
  await copies.last().getByRole("button", { name: "I have deleted this copy" }).click();
  await answer(studio);
  await expect(copies).toHaveCount(1);
});
