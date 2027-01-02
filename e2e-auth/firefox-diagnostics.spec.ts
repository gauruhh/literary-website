import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { publishableKey, quote, sql, supabaseUrl } from "./support";

/**
 * DIAGNOSTICS for two open Firefox findings (docs/security/phase-5-review.md, findings 7 and 13),
 * Firefox only. They keep the ORIGINAL failing steps: an accessibility scan, then a step that
 * moves on from the same page without a reload. Playwright's Firefox then crashes its page.
 *
 * They are ordinary tests on purpose: while Firefox crashes they FAIL, and the Firefox job stays
 * red. They are never skipped, retried or marked as expected to fail. The journeys themselves
 * (reader-account.spec.ts, protected-works.spec.ts) load the page afresh around that scan in Firefox:
 * a workaround that lets their other checks run, not a fix. When a diagnostic passes, the finding
 * still needs its own review before it is closed (owner, 2026-12-26).
 *
 * LOCAL stack, fabricated work, key and readers only.
 */
const run = Date.now();
const KEY = "Rw5-paper-kite-61";
const PASSWORD = `Placeholder${run % 1000}Aa`;
const TEXT = `Placeholder diagnostic text ${run} (fabricated).`;
const work = { id: "", slug: `e2e-diagnostic-${run}` };
const address = (name: string) => `e2e-diagnostic-${run}-${name}@example.com`;

/** A new confirmed reader, signed in on this page. */
async function signedIn(page: Page, name: string, next: string) {
  const email = address(name);
  const response = await fetch(`${supabaseUrl()}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: publishableKey(), "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: PASSWORD,
      data: { display_name: "Placeholder reader (fabricated)", age_declared: 13 },
    }),
  });
  expect(response.ok).toBe(true);
  sql(`update auth.users set email_confirmed_at = now() where email = ${quote(email)}`);
  // An account made here opens in Nepali (the default); the original steps start in English.
  sql(
    `update public.profile_settings set preferred_locale = 'en'
     where user_id = (select id from auth.users where email = ${quote(email)})`,
  );
  await page.goto(`/en/account/sign-in?next=${encodeURIComponent(next)}`);
  const form = page.locator("form[data-ready]").filter({ visible: true });
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="password"]').fill(PASSWORD);
  await form.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === next);
}

/** The same scan as the journeys' (every WCAG A and AA rule), with the same check. */
async function scan(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

test.beforeAll(() => {
  const doc = JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: TEXT }] }],
  });
  work.id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, excerpt, published_doc, published_version, published_at, access_level)
                values ('story', 'published', ${quote(work.slug)}, 'en', 'Placeholder diagnostic', 'Placeholder description (fabricated).',
                        ${quote(doc)}::jsonb, 1, now(), 'protected')
                returning id),
          d as (insert into public.work_drafts (work_id, title) select id, 'Placeholder diagnostic' from w)
     select id from w`,
  );
  sql(
    `insert into private.work_access_keys (work_id, key_hash, key_version)
     values (${quote(work.id)}, extensions.crypt(${quote(KEY)}, extensions.gen_salt('bf', 12)), 1)`,
  );
});

test.afterAll(() => {
  if (work.id) sql(`delete from public.works where id = ${quote(work.id)}`);
  sql(`delete from auth.users where email like ${quote(`e2e-diagnostic-${run}-%@example.com`)}`);
});

test("DIAGNOSTIC finding 7: scan the account page, then change the language without a reload", async ({
  page,
}) => {
  await signedIn(page, `f7-${randomUUID().slice(0, 8)}`, "/en/account");
  // The same steps as when the finding was made; since P7-7 B the language is chosen on the
  // account's own preferences page, so that page is the one scanned and saved without a reload.
  await page.goto("/en/account/preferences");
  await scan(page);
  const preferences = page.locator('[data-testid="preferences-form"][data-ready]');
  await preferences.locator('input[name="preferredLocale"][value="ne"]').check();
  await preferences.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/ne\/account\/preferences\?saved=1$/);
});

test("DIAGNOSTIC finding 13: scan the key form, then unlock the work without a reload", async ({
  page,
}) => {
  await signedIn(page, `f13-${randomUUID().slice(0, 8)}`, `/en/account/read/${work.slug}`);
  await expect(page.getByTestId("protected-locked")).toBeVisible();
  await scan(page);
  const form = page.locator("form[data-ready][data-testid=key-form]");
  await form.getByTestId("key-input").fill(KEY);
  await form.getByTestId("key-submit").click();
  await expect(page.locator("body")).toContainText(TEXT);
});
