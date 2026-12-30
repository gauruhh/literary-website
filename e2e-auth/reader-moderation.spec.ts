import { expect, request as playwrightRequest, test } from "@playwright/test";
import { answer, quote, signInWithCode, sql } from "./support";

/*
 * Phase 5 C4: the administrator moderates comments (post-moderation, ADR-018 revised
 * 2026-12-10). Runs after publishing.spec.ts (files run in name order, one worker), which leaves
 * published placeholder works with comments enabled. A fabricated reader and fabricated placeholder comments are created directly in
 * the LOCAL test database; the administrator acts through /admin/comments and /admin/moderation (aal2), and visitors
 * are plain requests with no session. Everything created here is removed at the end.
 */

test.describe.configure({ mode: "serial" });

const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;
const run = Date.now();
const text = {
  reported: `Placeholder reported comment ${run} (fabricated).`,
  other: `Placeholder other comment ${run} (fabricated).`,
  held: `Placeholder held comment ${run} (fabricated).`,
};
const ids = { reader: "", work: "", slug: "", reported: "", other: "", held: "" };

/** The public work page as a visitor sees it (no cookies, no session). */
async function visitorHtml() {
  const visitor = await playwrightRequest.newContext({ baseURL: BASE });
  const response = await visitor.get(`/en/works/${ids.slug}`);
  expect(response.status()).toBe(200);
  const html = await response.text();
  await visitor.dispose();
  return html;
}

const audits = (action: string, id: string) =>
  Number(
    sql(`select count(*) from public.audit_log where action = ${quote(action)}
         and entity_id = ${quote(id)}`),
  );

test.beforeAll(() => {
  ids.reader = sql(`with added as (
      insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data,
                              created_at, updated_at, email_confirmed_at)
      values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated',
              'authenticated', ${quote(`e2e-commenter-${run}@example.com`)},
              '{"display_name": "Placeholder commenter (fabricated)", "age_declared": 13}', now(), now(), now())
      returning id)
    select id from added`);
  ids.slug = sql(
    "select slug from public.works where status = 'published' and deleted_at is null and comments_enabled order by created_at limit 1",
  );
  expect(ids.slug).not.toBe("");
  ids.work = sql(`select id from public.works where slug = ${quote(ids.slug)}`);
  const add = (body: string, status: string) =>
    sql(`with added as (
        insert into public.comments (work_id, user_id, body, status)
        values (${quote(ids.work)}, ${quote(ids.reader)}, ${quote(body)}, ${quote(status)})
        returning id)
      select id from added`);
  ids.reported = add(text.reported, "approved");
  ids.other = add(text.other, "approved");
  // A comment held under the earlier pre-moderation policy: never published automatically.
  ids.held = add(text.held, "pending");
  sql(`insert into public.comment_reports (comment_id, reporter_id, reason)
       select ${quote(ids.reported)}, id, 'Placeholder report reason (fabricated)'
       from auth.users where email = ${quote(process.env.E2E_ADMIN_EMAIL ?? "")}`);
});

test.afterAll(() => {
  if (ids.reader) sql(`delete from auth.users where id = ${quote(ids.reader)}`);
});

test("the administrator hides, restores, marks spam, removes and resolves reports; all audited", async ({
  page,
}) => {
  // The comments were written straight into the database, so visitors' cached lists catch up
  // at the first moderation action (each expires the work's engagement tag, as in real use).
  await signInWithCode(page);
  // A report is settled in Moderation (owner, 2026-12-28); dismissing it leaves the comment public.
  await page.goto("/admin/moderation?view=reports");
  const open = page.getByTestId("comment-case").filter({ hasText: text.reported });
  await expect(open).toContainText("Placeholder report reason (fabricated)");
  await open.getByRole("button", { name: "Dismiss the report" }).click();
  // Only this test's report: an earlier test that stopped half-way may have left its own.
  await expect(open).toHaveCount(0);
  expect(
    sql(`select count(*) from public.comment_reports
         where comment_id = ${quote(ids.reported)} and resolved_at is null`),
  ).toBe("0");
  expect(await visitorHtml()).toContain(text.reported);
  const before = audits("comment.moderated", ids.reported);

  await page.goto("/admin/comments");
  await expect(page.getByRole("link", { name: "Reports are in Moderation" })).toBeVisible();
  const recent = (body: string) =>
    page.getByTestId("recent-comments").getByTestId("moderation-comment").filter({ hasText: body });
  const reported = recent(text.reported);
  const held = recent(text.held);
  await expect(held.getByTestId("moderation-status")).toHaveText("Held (earlier policy)");

  // Hide: gone from the public page at once; restore: back.
  await reported.getByRole("button", { name: "Hide" }).click();
  await expect(reported.getByTestId("moderation-status")).toHaveText("Hidden");
  expect(await visitorHtml()).not.toContain(text.reported);
  await reported.getByRole("button", { name: "Restore" }).click();
  await expect(reported.getByTestId("moderation-status")).toHaveText("Public");
  let html = await visitorHtml();
  expect(html).toContain(text.reported);
  expect(html).toContain(text.other);
  expect(html).not.toContain(text.held);
  expect(audits("comment.moderated", ids.reported)).toBe(before + 2);

  // Spam: hidden from visitors.
  const other = recent(text.other);
  await other.getByRole("button", { name: "Mark as spam" }).click();
  await expect(other.getByTestId("moderation-status")).toHaveText("Spam");
  html = await visitorHtml();
  expect(html).not.toContain(text.other);
  expect(sql(`select status from public.comments where id = ${quote(ids.other)}`)).toBe("spam");

  // Remove: deleted, and recorded as a moderation removal.
  await other.getByRole("button", { name: "Remove" }).click();
  await answer(page);
  await expect(page.getByTestId("recent-comments").getByText(text.other)).toHaveCount(0);
  expect(sql(`select count(*) from public.comments where id = ${quote(ids.other)}`)).toBe("0");
  expect(audits("comment.removed", ids.other)).toBe(1);

  // Phones: the admin navigation wraps instead of widening the page.
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // The held comment was never published by any of this.
  expect(sql(`select status from public.comments where id = ${quote(ids.held)}`)).toBe("pending");
  expect(await visitorHtml()).not.toContain(text.held);
});

test("readers cannot reach moderation", async ({ page }) => {
  await page.context().clearCookies();
  for (const path of ["/admin/comments", "/admin/moderation"]) {
    const response = await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login/);
    expect(response?.headers()["cache-control"] ?? "").toContain("no-store");
  }
});
