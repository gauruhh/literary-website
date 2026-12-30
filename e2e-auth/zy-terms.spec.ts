import { expect, test, type Browser, type Page } from "@playwright/test";
import { ANSWERED } from "./answered";
import { fits, MailCapture, newReader, newWork, scan, type Person } from "./readers";
import { answer, quote, signInWithCode, sql } from "./support";

/**
 * Policy versions and accepting updated Terms (owner, 2026-12-28), from the Studio to the reader.
 * Publishing asks every account of the LOCAL stack, so this runs late and takes everything back.
 * Time is moved in the database; the rules: supabase/tests/220_policies_terms.test.sql.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const mail = new MailCapture();
let studio: Page;
let reader: Person;
let work = { id: "", slug: "", title: "" };
const SUMMARY = "Placeholder summary of what changed (fabricated).";

/** Published versions never change; only this test's own can be moved or removed, as `postgres`. */
const versions = (change: string) =>
  sql(`begin; alter table public.policy_versions disable trigger policy_versions_keep; ${change};
       alter table public.policy_versions enable trigger policy_versions_keep; commit`);
const clear = () =>
  versions(`delete from public.notifications where kind = 'policy';
    delete from private.outbox where kind = 'policy'; delete from public.terms_acceptances;
    delete from public.policy_versions`);

/** The form counts days on the author's clock (Sydney), whatever the time in UTC. */
const day = (days: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(
    Date.now() + days * 86_400_000,
  );
async function publish(version: string, date: string) {
  await studio.goto("/admin/policies");
  const section = studio.getByTestId("policy-terms");
  await section.getByText(/^Publish (?:the first|a new) version$/).click();
  const form = section.locator("[data-testid=publish-terms][data-ready]");
  await form.getByLabel("Version", { exact: true }).fill(version);
  await form.getByLabel("Takes effect on (Sydney)").fill(date);
  await form.getByLabel("Summary in English").fill(SUMMARY);
  await form.getByLabel("Summary in Nepali").fill("नमुना सारांश।");
  await form.getByRole("button", { name: "Publish" }).click();
  await answer(studio);
  return form;
}

test.beforeAll(async ({ browser }) => {
  test.skip(
    sql("select count(*) from public.policy_versions") !== "0",
    "this database already has published policies",
  );
  await mail.start();
  work = newWork("terms");
  reader = await newReader(browser);
  studio = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  await signInWithCode(studio);
});
test.afterAll(async () => {
  mail.stop();
  if (!studio) return;
  clear();
  // The pages were cached with these versions; any press in the Studio has them read again.
  await studio.goto("/admin/policies");
  const withdraw = studio.getByTestId("policy-terms").getByRole("button", { name: "Withdraw it" });
  if (await withdraw.isVisible()) {
    await withdraw.click();
    await answer(studio);
  } else await publish("9.0", day(30));
  await expect(async () => {
    await studio.reload();
    await expect(studio.getByTestId("policy-terms")).toContainText("Draft, no effective date", {
      timeout: 1000,
    });
  }).toPass({ timeout: 20_000 });
  await studio.context().close();
  await reader.context.close();
  sql(`delete from auth.users where id = ${quote(reader.id)}
    or email in (${NEW.map(quote).join(", ")})`);
  sql(`delete from public.works where id = ${quote(work.id)}`);
});

/** The registration form, filled in and not sent yet. */
async function registration(browser: Browser, email: string) {
  const page = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  await page.goto("/en/account/sign-up");
  const form = page.locator("form[data-ready]");
  await form.locator('input[name="displayName"]').fill("Placeholder New");
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="password"]').fill("Placeholder123Aa");
  await form.locator('input[name="age"]').check();
  return {
    form,
    async send() {
      await form.locator('button[type="submit"]').click();
      await expect(page.getByTestId("account-message").filter({ visible: true })).toHaveText(
        /Check your email/,
      );
      await page.context().close();
      // The age is a matter of its own: declared either way.
      return sql(`select s.age_declared || ' ' || coalesce(string_agg(a.version, ','), 'none')
        from auth.users u join public.profile_settings s on s.user_id = u.id
        left join public.terms_acceptances a on a.user_id = u.id
        where u.email = ${quote(email)} group by s.age_declared`);
    },
  };
}
const NEW = ["shown", "stale"].map((name) => `terms-${name}-${Date.now()}@example.com`) as [
  string,
  string,
];
/** Opened while 1.0 applied, sent when 2.0 does (independent review, finding 5). */
let left: Awaited<ReturnType<typeof registration>>;

const dialog = (page: Page) => page.getByTestId("terms-dialog");

test("the first version: published from the Studio, then asked for once", async ({ browser }) => {
  const { page } = reader;
  await page.goto("/en/terms");
  await expect(page.getByTestId("policy-status")).toContainText(/draft/i);
  await studio.goto("/admin/policies");
  await scan(studio);
  await fits(studio);
  await publish("1.0", day(0));
  await expect(studio.getByTestId("policy-terms")).toContainText("Version 1.0 applies");

  await page.goto("/en/terms");
  await expect(page.getByTestId("policy-status")).not.toContainText(/draft/i);
  // Reading the Terms is not covered by the question; every other page is.
  await expect(dialog(page)).toHaveCount(0);
  await page.goto(`/en/works/${work.slug}`);
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toContainText("Terms of Use");
  await scan(page);
  await fits(page);
  // Escape is no answer, and nothing is accepted by itself.
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeVisible();
  const accepted = () =>
    sql(
      `select string_agg(version, ',' order by version) from public.terms_acceptances where user_id = ${quote(reader.id)}`,
    );
  expect(accepted()).toBe("");
  await dialog(page).getByRole("button", { name: "Accept updated Terms" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(accepted()).toBe("1.0");
  await page.goto("/en/account/privacy");
  await expect(page.getByTestId("terms-history")).toContainText("Version 1.0");
  // Whoever registers now has been shown it.
  const shown = await registration(browser, NEW[0]);
  await expect(shown.form.locator('input[name="terms"]')).toHaveValue("1.0");
  expect(await shown.send()).toBe("13 1.0");
  left = await registration(browser, NEW[1]);
  await expect(left.form.locator('input[name="terms"]')).toHaveValue("1.0");
  // Accepting the Terms never switches analytics on.
  const cookies = await reader.context.cookies();
  expect(cookies.find(({ name }) => name === "cookie-choice")?.value).toBe("essential");
});

test("a significant change: 14 days of notice for readers and visitors, then the question", async ({
  browser,
}) => {
  const { page } = reader;
  // Too early is refused, and what was typed stays.
  const refused = await publish("2.0", day(10));
  await expect(refused.getByRole("alert")).toBeVisible();
  await expect(refused.getByLabel("Summary in English")).toHaveValue(SUMMARY);
  await publish("2.0", day(16));
  await expect(studio.getByTestId("policy-terms")).toContainText("Version 2.0 is announced");

  const letter = await mail.next(reader.email, /Terms/);
  expect(letter.text).toContain(SUMMARY);
  await page.goto("/en/account/notifications");
  await expect(page.getByTestId("notifications")).toContainText("Terms of use");
  await page.goto(`/en/works/${work.slug}`);
  await expect(dialog(page)).toHaveCount(0);

  const guest = await (await browser.newContext({ storageState: ANSWERED })).newPage();
  await guest.goto("/en");
  await expect(guest.getByTestId("policy-news")).toBeVisible();
  await scan(guest);
  await fits(guest);
  await guest.goto("/en/terms/versions");
  await expect(guest.getByTestId("versions")).toContainText("2.0");
  await expect(guest.getByTestId("versions")).toContainText("1.0");
  await scan(guest);
  await guest.goto("/en/terms/versions/1.0");
  await expect(guest.getByTestId("legal")).toBeVisible();
  await guest.context().close();

  versions(
    `update public.policy_versions set published_at = published_at - interval '20 days', effective_at = effective_at - interval '20 days'`,
  );
  // Nobody agrees to a text that the form did not show: this reader will be asked.
  expect(await left.send()).toBe("13 none");
  await page.goto(`/en/works/${work.slug}`);
  await expect(dialog(page)).toContainText(SUMMARY);
  // Not accepting: the data, signing out and deleting stay possible; so does reading.
  await dialog(page).getByText("If you do not want to accept").click();
  await expect(dialog(page).getByRole("link", { name: "Download account data" })).toBeVisible();
  await expect(dialog(page).getByRole("link", { name: "Delete account" })).toBeVisible();
  for (const path of ["delete", "privacy", "notifications", "support"]) {
    await page.goto(`/en/account/${path}`);
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(dialog(page), path).toHaveCount(0);
  }
  expect((await page.request.get("/en/account/export")).status()).toBe(200);
  // Somebody who does not accept can really leave.
  const leaving = await newReader(browser, "Placeholder Leaving");
  sql("delete from public.terms_acceptances where user_id = " + quote(leaving.id));
  sql(
    `update auth.users set encrypted_password = extensions.crypt('Placeholder123Aa', extensions.gen_salt('bf'))
     where id = ${quote(leaving.id)}`,
  );
  await leaving.page.goto(`/en/works/${work.slug}`);
  await expect(dialog(leaving.page)).toBeVisible();
  await leaving.page.goto("/en/account/delete");
  const form = leaving.page.locator("[data-testid=delete-account-form][data-ready]");
  await form.locator("[name=password]").fill("Placeholder123Aa");
  await form.getByRole("button", { name: "Permanently delete my account" }).click();
  await expect(leaving.page).toHaveURL(/\/en#account-deleted$/);
  await leaving.context.close();
  await page.goto(`/ne/works/${work.slug}`);
  await dialog(page).locator("button.button").first().click();
  await expect(dialog(page)).toHaveCount(0);
  // The page refreshes itself after the answer; Firefox gives up a visit begun during it.
  await page.waitForLoadState("networkidle");
  await page.goto("/en/account/privacy");
  await expect(page.getByTestId("terms-history")).toContainText("Version 2.0");
  await expect(page.getByTestId("terms-history")).toContainText("Version 1.0");
});
