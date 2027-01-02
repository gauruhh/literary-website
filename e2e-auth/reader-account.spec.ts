import AxeBuilder from "@axe-core/playwright";
import { expect, request as playwrightRequest, test, type Page } from "@playwright/test";
import {
  accessTokenFromCookies,
  answer,
  decodeJwt,
  emailLink,
  env,
  publishableKey,
  quote,
  sql,
  supabaseUrl,
} from "./support";
import { zipFiles } from "../tests/support/zip";
import { freshLoadInFirefox } from "./firefox-fresh-load";

/*
 * Phase 5 C1: reader accounts against the LOCAL Supabase stack, with real emails caught by
 * Mailpit (supabase/config.jsonc → local_smtp). Fabricated addresses at example.com only.
 * Journey 3 (first half): sign up → confirm by email → account → sign out → sign in →
 * forgotten password → reset by email → sign in with the new password.
 */

test.describe.configure({ mode: "serial" });

const stamp = Date.now();
// Unique per run and browser: a run that stops before its account deletion must not leave a
// comment that the next browser's deletion check would mistake for its own.
const COMMENT = `Placeholder comment ${stamp} (fabricated).`;
const reader = {
  email: `e2e-reader-${stamp}@example.com`,
  password: `Placeholder${stamp % 1000}Aa`,
  newPassword: `Changed${stamp % 1000}Bb12`,
  name: "Placeholder reader (fabricated)",
};

// The page left behind stays in the document, hidden, with its own message.
const message = (page: Page) => page.getByTestId("account-message").filter({ visible: true });

async function fillSignIn(page: Page, locale: "ne" | "en", email: string, password: string) {
  await page.goto(`/${locale}/account/sign-in`);
  const form = page.locator("form[data-ready]");
  await expect(form).toBeVisible();
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="password"]').fill(password);
  await form.locator('button[type="submit"]').click();
}

async function axe(page: Page) {
  await freshLoadInFirefox(page); // workaround for findings 7 and 13, not a fix
  // After a Server Action the page's metadata may still be streaming in; check the page as a
  // reader finds it, with its title.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  await freshLoadInFirefox(page);
}

test("account pages: strict nonce CSP, never cached, never indexed, accessible in both languages", async ({
  page,
}) => {
  for (const path of [
    "/ne/account/sign-in",
    "/en/account/sign-up",
    "/ne/account/forgot-password",
  ]) {
    const violations: string[] = [];
    page.on("console", (entry) => {
      if (/Content Security Policy/i.test(entry.text())) violations.push(entry.text());
    });
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    const headers = response!.headers();
    expect(headers["content-security-policy"]).toMatch(
      /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
    );
    expect(headers["content-security-policy"]).not.toContain("'unsafe-inline'");
    expect(headers["content-security-policy"]).toContain("frame-src 'none'");
    expect(headers["cache-control"]).toContain("no-store");
    expect(headers["x-robots-tag"]).toContain("noindex");
    await expect(page.locator("form[data-ready]")).toBeVisible();
    // The theme script ran under the nonce policy.
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toMatch(/light|dark/);
    await axe(page);
    expect(violations).toEqual([]);
  }
  // The reading pages keep their static policy (unchanged).
  const home = await page.request.get("/en");
  expect(home.headers()["content-security-policy"]).toContain("'unsafe-inline'");
});

test("sign up → confirm by email → signed in; the same answer for an address already used", async ({
  page,
  browser,
}) => {
  const since = Date.now();
  await page.goto("/en/account/sign-up");
  const form = page.locator("form[data-ready]");
  await form.locator('input[name="displayName"]').fill(reader.name);
  await form.locator('input[name="email"]').fill(reader.email);
  await form.locator('input[name="password"]').fill(reader.password);
  await form.locator('input[name="age"]').check();
  await form.locator('button[type="submit"]').click();
  await expect(message(page)).toHaveText(/Check your email/);
  const answer = await message(page).textContent();

  // Not confirmed yet: no session. The address stays, the password goes and has the focus.
  await fillSignIn(page, "en", reader.email, reader.password);
  await expect(message(page)).toHaveText(/Sign-in failed/);
  await expect(page.locator('input[name="email"]:visible')).toHaveValue(reader.email);
  await expect(page.locator('input[name="password"]:visible')).toHaveValue("");
  await expect(page.locator('input[name="password"]:visible')).toBeFocused();

  // AUTH-04: the confirmation email once more, offered after every refusal. An address nobody
  // registered gets exactly the same offer and the same answer, and no email.
  const askAgain = async () => {
    const resend = page.getByTestId("resend-form").filter({ visible: true });
    await resend.getByRole("button", { name: "Send the confirmation email again" }).click();
    await expect(resend).toHaveAttribute("data-resting", "");
    return resend.getByTestId("resend-message").textContent();
  };
  const resentSince = Date.now() + 1000; // emailLink accepts one second earlier
  await page.waitForTimeout(1100); // Auth writes to one address at most once a second here
  const resent = await askAgain();
  expect(resent).toMatch(/Check your email/);
  const again2 = await emailLink(reader.email, resentSince, "signup");
  expect(new URL(again2).pathname).toBe("/auth/confirm");
  await fillSignIn(page, "en", `nobody-${stamp}@example.com`, reader.password);
  await expect(message(page)).toHaveText(/Sign-in failed/);
  expect(await askAgain()).toBe(resent);

  // Signing up again with the same address gives exactly the same answer (no enumeration).
  const again = await browser.newPage();
  await again.goto("/en/account/sign-up");
  const second = again.locator("form[data-ready]");
  await second.locator('input[name="displayName"]').fill("Someone else (fabricated)");
  await second.locator('input[name="email"]').fill(reader.email);
  await second.locator('input[name="password"]').fill(reader.newPassword);
  await second.locator('input[name="age"]').check();
  await second.locator('button[type="submit"]').click();
  await expect(again.getByTestId("account-message")).toHaveText(answer!);
  await again.close();

  // The link works in a fresh browser context (token_hash, not a browser-bound code).
  const link = await emailLink(reader.email, since, "signup");
  expect(new URL(link).pathname).toBe("/auth/confirm");
  const elsewhere = await browser.newContext();
  const confirmPage = await elsewhere.newPage();
  await confirmPage.goto(link);
  await expect(confirmPage).toHaveURL(/\/en\/account\?welcome=1$/);
  await expect(confirmPage.getByTestId("account-notice")).toBeVisible();
  await expect(confirmPage.getByTestId("signed-in-as")).toContainText(reader.email);
  await expect(confirmPage.getByText(reader.name)).toBeVisible();

  // A reader session: aal1, no admin claim.
  const claims = decodeJwt((await accessTokenFromCookies(elsewhere))!);
  expect(claims.aal).toBe("aal1");
  expect(claims.user_role ?? null).toBeNull();

  // The link is single use.
  const reused = await (await browser.newContext()).newPage();
  await reused.goto(link);
  await expect(reused).toHaveURL(/\/en\/account\/sign-in\?link=invalid$/);
  await expect(reused.getByTestId("link-invalid")).toBeVisible();
  await elsewhere.close();
});

test("sign out, wrong password, sign in; reading pages carry nothing personal", async ({
  page,
}) => {
  await fillSignIn(page, "en", reader.email, "Wrong-password-123");
  await expect(message(page)).toHaveText(/Sign-in failed/);
  expect(await accessTokenFromCookies(page.context())).toBeNull();

  // Signed in from the Nepali page, the account opens in its own language: English, the
  // language this reader signed up in (stored when the email was confirmed).
  await fillSignIn(page, "ne", reader.email, reader.password);
  await expect(page).toHaveURL(/\/en\/account$/);
  await expect(page.getByTestId("signed-in-as")).toContainText(reader.email);
  await axe(page);

  // The cached reading pages are the same for everyone: no address or name in them.
  const home = await page.goto("/ne");
  const html = await home!.text();
  expect(html).not.toContain(reader.email);
  expect(html).not.toContain(reader.name);

  // P7-3: the header shows the reader's initial in place of the account icon, filled in by the
  // browser from a private, uncached request (the page itself stays the same for everyone).
  const badge = await page.request.get("/api/reader-badge");
  expect(badge.status()).toBe(200);
  expect(badge.headers()["cache-control"]).toContain("no-store");
  expect(await badge.json()).toEqual({
    initial: "P",
    avatarUrl: null,
    unread: false,
    terms: false,
  });
  const account = page.getByTestId("account-link");
  await expect(account).toHaveAttribute("data-signed-in", "");
  await expect(account).toContainText("P");
  await expect(account).toHaveAccessibleName("खाता");

  // Signed-in readers are not administrators.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);

  await page.goto("/ne/account");
  await page.getByRole("button", { name: "साइन आउट" }).click();
  await expect(page).toHaveURL(/\/ne$/);
  expect(await accessTokenFromCookies(page.context())).toBeNull();
  // Signed out: the outline icon again, and no badge for a visitor.
  await expect(page.getByTestId("account-link")).not.toHaveAttribute("data-signed-in");
  expect((await page.request.get("/api/reader-badge")).status()).toBe(204);
  await page.goto("/ne/account");
  await expect(page).toHaveURL(/\/ne\/account\/sign-in$/);
});

test("forgotten password: same answer for any address; the emailed link sets a new password", async ({
  page,
  browser,
}) => {
  // An address without an account gets the same answer.
  await page.goto("/en/account/forgot-password");
  let form = page.locator("form[data-ready]");
  await form.locator('input[name="email"]').fill(`nobody-${stamp}@example.com`);
  await form.locator('button[type="submit"]').click();
  await expect(message(page)).toHaveText(/Check your email/);
  const answer = await message(page).textContent();

  // From a work: the way back to it goes through the email and the new password (P7-7 A).
  const work = "/en/works/placeholder-address";
  const since = Date.now();
  await page.goto(`/en/account/sign-in?next=${encodeURIComponent(work)}`);
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page).toHaveURL(`/en/account/forgot-password?next=${encodeURIComponent(work)}`);
  form = page.locator("form[data-ready]").filter({ visible: true });
  await form.locator('input[name="email"]').fill(reader.email);
  await form.locator('button[type="submit"]').click();
  await expect(message(page)).toHaveText(answer!);

  const link = await emailLink(reader.email, since, "recovery");
  const context = await browser.newContext();
  const reset = await context.newPage();
  await reset.goto(link);
  await expect(reset).toHaveURL(`/en/account/new-password?next=${encodeURIComponent(work)}`);
  const passwordForm = reset.locator("form[data-ready]");
  await passwordForm.locator('input[name="password"]').fill(reader.newPassword);
  await passwordForm.locator('input[name="confirm"]').fill(`${reader.newPassword}x`);
  await passwordForm.locator('button[type="submit"]').click();
  await expect(reset.getByTestId("account-message")).toHaveText(/different/);
  await passwordForm.locator('input[name="password"]').fill(reader.newPassword);
  await passwordForm.locator('input[name="confirm"]').fill(reader.newPassword);
  await passwordForm.locator('button[type="submit"]').click();
  await expect(reset).toHaveURL(`/en/account?password=changed&next=${encodeURIComponent(work)}`);
  await expect(
    reset.getByTestId("account-notice").locator(`a[href="${work}"]`),
    "the way back to the work",
  ).toBeVisible();
  await context.close();

  await fillSignIn(page, "en", reader.email, reader.password);
  await expect(message(page)).toHaveText(/Sign-in failed/);
  await fillSignIn(page, "en", reader.email, reader.newPassword);
  await expect(page).toHaveURL(/\/en\/account$/);
});

test("administrators cannot use the reader sign-in; a forged email link is refused", async ({
  page,
}) => {
  await page.context().clearCookies();
  await fillSignIn(page, "en", env("E2E_ADMIN_EMAIL"), env("E2E_ADMIN_PASSWORD"));
  await expect(message(page)).toHaveText(/Sign-in failed/);
  expect(await accessTokenFromCookies(page.context())).toBeNull();

  for (const forged of [
    "/auth/confirm?type=signup&token_hash=not-a-real-token-hash",
    "/auth/confirm?type=magiclink&token_hash=abcdefghijkl",
    "/auth/confirm?type=signup&token_hash=abcdefghijkl&next=https://example.org/",
  ]) {
    const response = await page.request.get(forged, { maxRedirects: 0 });
    expect(response.status()).toBe(303);
    expect(response.headers()["location"]).toMatch(/^\/(?:ne|en)\/account\/sign-in\?link=invalid$/);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
});

test("narrow screens: the account link is in the header and nothing overflows", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of ["/ne", "/en/account/sign-up", "/ne/account/sign-in"]) {
    await page.goto(path);
    // On failure, the elements that stick out (tag, classes, right edge), to find the cause.
    const overflow = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth <= width) return [];
      return [...document.querySelectorAll("body *")]
        .map((element) => ({ element, right: element.getBoundingClientRect().right }))
        .filter(({ right }) => right > width + 0.5)
        .slice(0, 8)
        .map(
          ({ element, right }) =>
            `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 60)} → ${Math.round(right)}`,
        );
    });
    expect(overflow, `${path} overflows at 320 px`).toEqual([]);
  }
  // P7-3: the account icon stays in the header on phones, inside the window, a 44 px target.
  await page.goto("/en");
  const account = page.getByTestId("account-link");
  await expect(account).toBeVisible();
  await expect(account).toHaveAccessibleName("Account");
  const box = (await account.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  // 44 px (2.75rem); Firefox reports sub-pixel sizes such as 43.999996.
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
  await account.click();
  await expect(page).toHaveURL(/\/en\/account\/sign-in$/);
});

/** A password sign-in through the Auth API: the tokens, and the `amr` password time. */
async function authToken(body: Record<string, string>, grant: "password" | "refresh_token") {
  const response = await fetch(`${supabaseUrl()}/auth/v1/token?grant_type=${grant}`, {
    method: "POST",
    headers: { apikey: publishableKey(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(response.status).toBe(200);
  const tokens = (await response.json()) as { access_token: string; refresh_token: string };
  const amr = decodeJwt(tokens.access_token).amr as { method: string; timestamp: number }[];
  return { ...tokens, passwordAt: amr.find((entry) => entry.method === "password")?.timestamp };
}

test("C3: reactions: totals for everyone, toggled by a signed-in reader, nothing personal cached", async ({
  page,
  browser,
}) => {
  const slug = sql(
    "select slug from public.works where status = 'published' and deleted_at is null order by created_at limit 1",
  );
  expect(slug).not.toBe("");
  const workId = sql(`select id from public.works where slug = ${quote(slug)}`);
  const total = () =>
    Number(
      sql(
        `select coalesce((select loved + heartbreaking + thought_provoking + beautiful + emotional
                          from public.work_engagement where work_id = ${quote(workId)}), 0)`,
      ),
    );
  const before = total();
  // The total stands above the toolbar; a work without reactions shows none, never a zero.
  const shows = (target: Page, count: number) =>
    count === 0
      ? expect(target.getByTestId("reactions-total")).toHaveCount(0)
      : expect(target.getByTestId("reactions-total")).toHaveText(String(count));

  // A visitor: the totals; trying to react opens the guest prompt (P7-5: shown only when a
  // visitor tries to take part), which leads to sign-in and back to the work. Nothing is
  // recorded.
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(`/en/works/${slug}`);
  const visitorBar = visitor.locator('[data-testid="reactions"][data-ready]');
  await shows(visitor, before);
  const prompt = visitor.getByTestId("guest-prompt");
  await expect(prompt).toBeHidden();
  const visitorLike = visitorBar.getByTestId("like");
  await expect(visitorLike).toHaveAccessibleName("Like");
  await visitorLike.click();
  await expect(prompt).toBeVisible();
  await expect(prompt.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    `/en/account/sign-in?next=${encodeURIComponent(`/en/works/${slug}`)}`,
  );
  await expect(prompt.getByRole("link", { name: "Create an account" })).toHaveAttribute(
    "href",
    // AUTH-01 (P7-6 B): registration keeps the work too.
    `/en/account/sign-up?next=${encodeURIComponent(`/en/works/${slug}`)}`,
  );
  await visitor.keyboard.press("Escape");
  await expect(prompt).toBeHidden();
  await shows(visitor, before);
  expect(total()).toBe(before);

  // The reader reacts; the total and the pressed state follow, and survive a reload.
  await page.context().clearCookies();
  await fillSignIn(page, "en", reader.email, reader.newPassword);
  await expect(page).toHaveURL(/\/en\/account$/);
  await page.goto(`/en/works/${slug}`);
  let bar = page.locator('[data-testid="reactions"][data-ready]');
  const like = bar.getByTestId("like");
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await like.click();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await expect(like).toHaveAccessibleName("Love");
  await shows(page, before + 1);
  await expect.poll(total).toBe(before + 1);
  await page.reload();
  bar = page.locator('[data-testid="reactions"][data-ready]');
  await expect(bar.getByTestId("like")).toHaveAttribute("aria-pressed", "true");
  await shows(page, before + 1);
  await axe(page);

  // The served HTML holds the shared total only: never the reader's own state or identity.
  const served = await page.request.get(`/en/works/${slug}`);
  // A reader's session changes nothing about how the page is served (C6, Phase 5 AC): the
  // same caching headers as for an anonymous visitor, and no session cookie set.
  const anonymous = await playwrightRequest.newContext({ baseURL: new URL(page.url()).origin });
  const visitorHeaders = (await anonymous.get(`/en/works/${slug}`)).headers();
  await anonymous.dispose();
  console.warn(
    `[cache] work page: visitor "${visitorHeaders["cache-control"]}", signed-in reader "${served.headers()["cache-control"]}"`,
  );
  expect(served.headers()["cache-control"]).toBe(visitorHeaders["cache-control"]);
  expect(served.headers()["set-cookie"]).toBeUndefined();
  const html = await served.text();
  expect(html).not.toContain('aria-pressed="true"');
  expect(html).not.toContain(reader.email);
  // Others see the new total (the engagement tag was expired, not the work's text).
  await visitor.reload();
  await shows(visitor, before + 1);
  await visitorContext.close();

  // And back off.
  await bar.getByTestId("like").click();
  await expect(bar.getByTestId("like")).toHaveAttribute("aria-pressed", "false");
  await expect.poll(total).toBe(before);
});

test("C4: comments: post, edit, reply, delete, report; text only; nothing personal cached", async ({
  page,
  browser,
}) => {
  const slug = sql(
    "select slug from public.works where status = 'published' and deleted_at is null and comments_enabled order by created_at limit 1",
  );
  expect(slug).not.toBe("");
  const workId = sql(`select id from public.works where slug = ${quote(slug)}`);
  // Another account's public comment, to report (the E2E administrator, fabricated text).
  const otherId = sql(`with added as (
      insert into public.comments (work_id, user_id, body, status)
      select ${quote(workId)}, id, 'Placeholder comment by someone else (fabricated).', 'approved'
      from auth.users where email = ${quote(env("E2E_ADMIN_EMAIL"))}
      returning id)
    select id from added`);
  expect(otherId).toMatch(/^[0-9a-f-]{36}$/);
  const path = `/en/works/${slug}`;

  // A visitor is never given a form: trying to write opens the guest prompt (P7-5), which
  // offers sign-in back to the work. (The comment above was written straight into the
  // database, so the cached list shows it only after the next comment action expires the
  // work's engagement tag, as every action in the app does.)
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(path);
  const visitorThread = visitor.locator('[data-testid="comments"][data-ready]');
  await expect(visitorThread.getByTestId("comment-form")).toHaveCount(0);
  const prompt = visitor.getByTestId("guest-prompt");
  await expect(prompt).toBeHidden();
  await visitorThread.getByRole("button", { name: "Write a comment" }).click();
  await expect(prompt).toBeVisible();
  await expect(prompt.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    `/en/account/sign-in?next=${encodeURIComponent(path)}`,
  );
  await prompt.getByRole("button", { name: "Not now" }).click();
  await expect(prompt).toBeHidden();
  await expect(visitorThread.getByTestId("comment-form")).toHaveCount(0);

  await page.context().clearCookies();
  await fillSignIn(page, "en", reader.email, reader.newPassword);
  await expect(page).toHaveURL(/\/en\/account$/);
  await page.goto(path);
  const thread = page.locator('[data-testid="comments"][data-ready]');
  const form = thread.getByTestId("comment-compose").getByTestId("comment-form");
  // The form comes before the comments (owner, 2026-12-17), checked below once there is one: a
  // work without comments shows no list (owner, 2026-12-27). Wait for the readers' island: the
  // visitors' thread it replaces also carries data-ready, without a form.
  await expect(form).toBeVisible();

  // Post: public at once (post-moderation), marked as the reader's own.
  const first = "Placeholder comment (fabricated), first.";
  await form.locator("textarea").fill(first);
  await form.getByRole("button", { name: "Post" }).click();
  const mine = thread.locator('[data-testid="comment"][data-own]').filter({ hasText: first });
  await expect(mine).toBeVisible();
  await expect(form.locator("textarea")).toHaveValue("");
  expect(
    await thread.evaluate((element) => {
      const compose = element.querySelector('[data-testid="comment-compose"]');
      const list = element.querySelector(".comment-list");
      return Boolean(
        compose && list && compose.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }),
  ).toBe(true);

  // Plain text only: markup is shown as typed and never runs.
  const markup = '<b>Placeholder</b><img src=x onerror="window.__pwned=1"> (fabricated)';
  await form.locator("textarea").fill(markup);
  await form.getByRole("button", { name: "Post" }).click();
  const shown = thread.getByTestId("comment-body").filter({ hasText: "<b>Placeholder</b>" });
  await expect(shown).toHaveText(markup);
  expect(await shown.locator("b, img").count()).toBe(0);
  expect(
    await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned),
  ).toBeUndefined();

  // The database's rules answer through the form: more than two links are refused.
  await form.locator("textarea").fill("See https://a.example https://b.example https://c.example");
  await form.getByRole("button", { name: "Post" }).click();
  await expect(thread.getByTestId("comment-status")).toHaveText(/more than two links/);

  // Edit: the text changes and an "Edited" mark appears.
  await mine.getByRole("button", { name: "Edit" }).click();
  const edited = "Placeholder comment (fabricated), edited.";
  // The one comment being edited (its text is now in the textarea).
  const editing = thread
    .locator('[data-testid="comment"]')
    .filter({ has: page.locator("textarea") });
  await editing.locator("textarea").fill(edited);
  await editing.getByRole("button", { name: "Save changes" }).click();
  const mineEdited = thread
    .locator('[data-testid="comment"][data-own]')
    .filter({ hasText: edited });
  await expect(mineEdited.getByTestId("comment-edited")).toHaveText("Edited");

  // Reply (one level), then delete the reply.
  await mineEdited.getByRole("button", { name: "Reply" }).click();
  const reply = "Placeholder reply (fabricated).";
  await mineEdited.getByTestId("comment-form").locator("textarea").fill(reply);
  await mineEdited.getByTestId("comment-form").getByRole("button", { name: "Post" }).click();
  const replyComment = thread
    .locator('[data-testid="comment"][data-own]')
    .filter({ hasText: reply });
  await expect(replyComment).toBeVisible();
  await expect(replyComment.getByRole("button", { name: "Reply" })).toHaveCount(0);
  // Deleting asks first (P7-6 C): Cancel has the focus, Escape leaves everything as it was.
  const remove = replyComment.getByRole("button", { name: "Delete" });
  await remove.click();
  const question = page.getByTestId("confirm-dialog");
  await expect(question).toHaveAccessibleName("Delete this comment?");
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(remove).toBeFocused();
  await expect(replyComment).toBeVisible();
  await remove.click();
  await question.getByTestId("confirm-yes").click();
  await expect(thread.getByText(reply)).toHaveCount(0);
  await expect(thread.getByTestId("comment-status")).toHaveText("Comment deleted.");
  await expect(thread.getByTestId("comment-status")).toBeFocused();

  // Offline: said beside the form, and nothing typed is lost.
  await form.locator("textarea").fill("Placeholder typed offline (fabricated).");
  await page.context().setOffline(true);
  await form.getByRole("button", { name: "Post" }).click();
  await expect(thread.getByTestId("comment-status")).toHaveText(/You are offline/);
  await expect(form.locator("textarea")).toHaveValue("Placeholder typed offline (fabricated).");
  await page.context().setOffline(false);
  await expect(thread.getByTestId("comment-status")).toHaveText(/connected again/);

  // What is typed while the comment before it is being posted stays in the form.
  // (LOCAL test database only: the comments above must not use up the limit of five a minute.)
  sql(`delete from private.rate_events
       where user_id = (select id from auth.users where email = ${quote(reader.email)})`);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**${path}`, async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  const quick = "Placeholder posted slowly (fabricated).";
  await form.locator("textarea").fill(quick);
  await form.getByRole("button", { name: "Post" }).click();
  await form.locator("textarea").fill("Placeholder typed meanwhile (fabricated).");
  release();
  await expect(thread.getByTestId("comment-body").filter({ hasText: quick })).toBeVisible();
  await expect(form.locator("textarea")).toHaveValue("Placeholder typed meanwhile (fabricated).");
  await page.unroute(`**${path}`);
  const slow = thread.locator('[data-testid="comment"][data-own]').filter({ hasText: quick });
  await slow.getByRole("button", { name: "Delete" }).click();
  await question.getByTestId("confirm-yes").click();
  await expect(thread.getByText(quick)).toHaveCount(0);

  // Report someone else's comment, once.
  const other = thread.locator('[data-testid="comment"]').filter({
    hasText: "Placeholder comment by someone else (fabricated).",
  });
  await expect(other.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await other.getByRole("button", { name: "Report" }).click();
  const report = other.getByTestId("report-form");
  await report.locator("select").selectOption({ label: "Spam" });
  await report.locator("textarea").fill("Placeholder reason (fabricated)");
  await report.getByRole("button", { name: "Send report" }).click();
  await expect(other.getByText("Reported. Thank you.")).toBeVisible();
  expect(
    sql(`select count(*) from public.comment_reports where comment_id = ${quote(otherId)}`),
  ).toBe("1");
  // Scanned on a fresh load: Playwright's Firefox crashed (twice, Admin auth 48571312421 and
  // 48645542766) when axe ran after this long run of in-page updates; the cause is open
  // (docs/security/phase-5-review.md, finding 7).
  await page.reload();
  await expect(page.locator('[data-testid="comments"][data-ready]')).toBeVisible();
  await axe(page);

  // Shared HTML: public comments only, nobody's account state or address.
  const html = await (await page.request.get(path)).text();
  expect(html).toContain(edited);
  expect(html).not.toContain("data-own");
  expect(html).not.toContain(reader.email);
  await visitor.reload();
  const visitorAfter = visitor.locator('[data-testid="comments"][data-ready]');
  await expect(visitorAfter.getByText(edited)).toBeVisible();
  await expect(
    visitorAfter.getByText("Placeholder comment by someone else (fabricated)."),
  ).toBeVisible();
  await visitorContext.close();

  // Leave nothing for the later tests (the C2 export expects only its own comment).
  sql(`delete from public.comments where id = ${quote(otherId)}
       or user_id = (select id from auth.users where email = ${quote(reader.email)})`);
});

test("C2: profile, preferences, export, and deleting the account leaves nothing behind", async ({
  page,
}) => {
  await page.context().clearCookies();
  await fillSignIn(page, "en", reader.email, reader.newPassword);
  await expect(page).toHaveURL(/\/en\/account$/);
  await axe(page);
  const userId = sql(`select id from auth.users where email = ${quote(reader.email)}`);
  expect(userId).toMatch(/^[0-9a-f-]{36}$/);

  // Display name.
  const renamed = "Placeholder reader, renamed (fabricated)";
  const profile = page.locator('[data-testid="profile-form"][data-ready]');
  await profile.locator('input[name="displayName"]').fill(renamed);
  await profile.locator('button[type="submit"]').click();
  await expect(page.getByTestId("profile-message")).toHaveText("Saved.");
  await expect(profile.locator('input[name="displayName"]')).toHaveValue(renamed);
  expect(sql(`select display_name from public.profiles where id = ${quote(userId)}`)).toBe(renamed);

  // The other sections of the account (P7-7 B), each a page of its own.
  for (const [name, path] of [
    ["Protected works", "protected-works"],
    ["Security", "security"],
    ["Privacy", "privacy"],
    ["Preferences", "preferences"],
  ] as const) {
    const sections = page.getByRole("navigation", { name: "Account sections" });
    await sections.filter({ visible: true }).getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`/en/account/${path}$`));
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(
      page.locator('.account-nav a[aria-current="page"]').filter({ visible: true }),
    ).toHaveText(name);
    if (path === "protected-works")
      await expect(page.getByTestId("no-protected-works")).toBeVisible();
    await axe(page);
  }

  // Theme applies at once; a new language reopens the preferences in it.
  let preferences = page.locator('[data-testid="preferences-form"][data-ready]');
  await preferences.locator('input[name="preferredTheme"][value="dark"]').check();
  await preferences.locator('input[name="preferredLocale"][value="en"]').check();
  await preferences.locator('button[type="submit"]').click();
  await expect(page.getByTestId("preferences-message")).toHaveText("Saved.");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  preferences = page.locator('[data-testid="preferences-form"][data-ready]');
  await preferences.locator('input[name="preferredTheme"][value="light"]').check();
  await preferences.locator('input[name="preferredLocale"][value="ne"]').check();
  await preferences.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/ne\/account\/preferences\?saved=1$/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(
    sql(
      `select preferred_locale || ',' || preferred_theme from public.profile_settings where user_id = ${quote(userId)}`,
    ),
  ).toBe("ne,light");

  // FR-18: signed in, the header's theme switch also saves to the account ...
  await page.goto("/ne");
  await page.locator('[data-testid="theme-toggle"][data-ready]').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect
    .poll(() =>
      sql(`select preferred_theme from public.profile_settings where user_id = ${quote(userId)}`),
    )
    .toBe("dark");
  // ... and a sign-in elsewhere (here: a browser with nothing stored) brings the account's theme
  // and language with it, before the first paint.
  await page.evaluate(() => localStorage.clear());
  await page.context().clearCookies();
  await fillSignIn(page, "en", reader.email, reader.newPassword);
  await expect(page).toHaveURL(/\/ne\/account$/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
  expect((await page.context().cookies()).some((cookie) => cookie.name === "theme-sync")).toBe(
    false,
  );

  // Fabricated engagement on a published work, so the export and the deletion have rows to show.
  // The comment is posted through the page (as a reader does), so a visitor sees it and, after
  // the deletion, must stop seeing it: deleting an account expires the cached comment lists.
  const workSlug = sql(
    "select slug from public.works where status = 'published' and deleted_at is null and comments_enabled order by created_at limit 1",
  );
  const workId = sql(`select id from public.works where slug = ${quote(workSlug)}`);
  expect(workId).toMatch(/^[0-9a-f-]{36}$/);
  await page.goto(`/en/works/${workSlug}`);
  const commentForm = page
    .locator('[data-testid="comments"][data-ready]')
    .getByTestId("comment-compose")
    .getByTestId("comment-form");
  await commentForm.locator("textarea").fill(COMMENT);
  await commentForm.getByRole("button", { name: "Post" }).click();
  await expect(
    page.locator('[data-testid="comment"][data-own]').filter({
      hasText: COMMENT,
    }),
  ).toBeVisible();
  // A visitor: no cookies, no session.
  const visitorPage = async () => {
    const visitor = await playwrightRequest.newContext({ baseURL: new URL(page.url()).origin });
    const html = await (await visitor.get(`/en/works/${workSlug}`)).text();
    await visitor.dispose();
    return html;
  };
  expect(await visitorPage()).toContain(COMMENT);
  sql(`insert into public.reactions (work_id, user_id, kind)
       values (${quote(workId)}, ${quote(userId)}, 'loved')`);

  // Export: private, a file, the reader's own data only, never who moderated.
  const exported = await page.request.get("/en/account/export");
  expect(exported.status()).toBe(200);
  expect(exported.headers()["cache-control"]).toContain("no-store");
  expect(exported.headers()["content-disposition"]).toContain("attachment");
  expect(exported.headers()["content-type"]).toBe("application/zip");
  const files = zipFiles(await exported.body());
  expect(files.get("README.txt")!.toString()).toContain("What is not included, and why");
  const text = files.get("account-data.json")!.toString();
  expect(text).not.toContain("moderated_by");
  const data = JSON.parse(text) as {
    account: { id: string; email: string };
    profile: { display_name: string };
    settings: { preferred_locale: string };
    comments: { body: string }[];
    reactions: { kind: string }[];
    age_confirmation: { at_least: number; confirmed_at: string } | null;
  };
  expect(data.account).toMatchObject({ id: userId, email: reader.email });
  expect(data.profile.display_name).toBe(renamed);
  // Confirmed in the form, with the time; no birth date anywhere.
  expect(data.age_confirmation?.at_least).toBe(13);
  expect(text).not.toMatch(/birth/i);
  expect(data.settings.preferred_locale).toBe("ne");
  expect(data.comments.map((comment) => comment.body)).toEqual([COMMENT]);
  expect(data.reactions.map((reaction) => reaction.kind)).toEqual(["loved"]);
  const anonymous = await page.context().browser()!.newContext();
  const refused = await anonymous.request.get("/en/account/export", { maxRedirects: 0 });
  expect(refused.status()).toBe(303);
  expect(refused.headers()["location"]).toBe("/en/account/sign-in");
  await anonymous.close();

  // Refreshing a token keeps the time of the password sign-in (deletion needs a recent one).
  const first = await authToken({ email: reader.email, password: reader.newPassword }, "password");
  expect(first.passwordAt).toBeGreaterThan(0);
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const refreshed = await authToken({ refresh_token: first.refresh_token }, "refresh_token");
  expect(refreshed.passwordAt).toBe(first.passwordAt);

  // An avatar file, uploaded with the reader's own token (storage policy: own folder only), so
  // the deletion has a file to remove.
  const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  const upload = await fetch(`${supabaseUrl()}/storage/v1/object/avatars/${userId}/avatar.png`, {
    method: "POST",
    headers: {
      apikey: publishableKey(),
      Authorization: `Bearer ${refreshed.access_token}`,
      "Content-Type": "image/png",
    },
    body: pixel,
  });
  expect(upload.status).toBe(200);
  expect(
    sql(
      `select count(*) from storage.objects where bucket_id = 'avatars' and name = ${quote(`${userId}/avatar.png`)}`,
    ),
  ).toBe("1");

  // C2b: the account page's picture upload. The server stores only its own 256 px WebP (never
  // the uploaded bytes) and removes the older file; a file that is not an image is refused.
  await page.goto("/en/account");
  const editor = page.locator('[data-testid="profile-form"][data-ready]');
  const said = page.getByTestId("profile-message");
  await editor.locator('input[name="avatar"]').setInputFiles({
    name: "not-an-image.png",
    mimeType: "image/png",
    buffer: Buffer.from("text"),
  });
  await expect(said).toHaveText(/could not be used/);
  // The server refuses it too, whatever a browser sends: the action itself is unit-tested.
  await editor
    .locator('input[name="avatar"]')
    .setInputFiles({ name: "pixel.png", mimeType: "image/png", buffer: pixel });
  await expect(page.getByTestId("avatar-preview")).toBeVisible();
  // Only shown so far: nothing is stored before the reader saves.
  expect(
    sql(`select coalesce(avatar_path, '') from public.profiles where id = ${quote(userId)}`),
  ).toBe("");
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(said).toHaveText("Saved.");
  await expect(page.getByTestId("avatar-image")).toBeVisible();
  // The header shows it at once, by an address without the account's number.
  const own = page.getByTestId("account-link").locator("img");
  await expect(own).toHaveAttribute("src", /^\/api\/avatar\?\d+$/);
  await expect.poll(() => own.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(256);
  expect(await page.content()).not.toContain(userId);
  expect(
    sql(
      `select string_agg(name, ',' order by name) from storage.objects where bucket_id = 'avatars' and name like ${quote(`${userId}/%`)}`,
    ),
  ).toBe(`${userId}/avatar.webp`);
  expect(sql(`select avatar_path from public.profiles where id = ${quote(userId)}`)).toBe(
    `${userId}/avatar.webp`,
  );
  const stored = Buffer.from(
    await (
      await fetch(`${supabaseUrl()}/storage/v1/object/public/avatars/${userId}/avatar.webp`)
    ).arrayBuffer(),
  );
  expect([stored.subarray(0, 4).toString(), stored.subarray(8, 12).toString()]).toEqual([
    "RIFF",
    "WEBP",
  ]);
  await axe(page);

  // Beside the reader's comment, for everyone, and nowhere the account's number (COMMENT-06).
  const commentId = sql(`select id from public.comments where user_id = ${quote(userId)}`);
  const seen = await visitorPage();
  expect(seen).toContain(`/api/avatar/${commentId}`);
  expect(seen).toContain(renamed);
  expect(seen).not.toContain(userId);
  const anyone = await playwrightRequest.newContext({ baseURL: new URL(page.url()).origin });
  const beside = await anyone.get(`/api/avatar/${commentId}`);
  expect(beside.status()).toBe(200);
  expect(beside.headers()["content-type"]).toBe("image/webp");
  expect(JSON.stringify(beside.headers())).not.toContain(userId);
  // Hidden by the author of the site: the picture goes with the comment.
  sql(`update public.comments set status = 'hidden' where id = ${quote(commentId)}`);
  expect((await anyone.get(`/api/avatar/${commentId}`)).status()).toBe(404);
  sql(`update public.comments set status = 'approved' where id = ${quote(commentId)}`);
  expect((await anyone.get("/api/avatar")).status()).toBe(404);
  await anyone.dispose();
  // Removed: the letter again, here, in the header and beside the comment.
  await editor.getByRole("button", { name: "Remove", exact: true }).click();
  await answer(page);
  await expect(said).toHaveText("Picture removed.");
  await expect(page.getByTestId("avatar-initial")).toBeVisible();
  await expect(own).toHaveCount(0);
  expect(await visitorPage()).not.toContain("/api/avatar/");
  // And once more, so that the deletion has a file to remove.
  await editor
    .locator('input[name="avatar"]')
    .setInputFiles({ name: "pixel.png", mimeType: "image/png", buffer: pixel });
  await expect(page.getByTestId("avatar-preview")).toBeVisible();
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(said).toHaveText("Saved.");
  await expect(page.getByTestId("avatar-image")).toBeVisible();

  // Deletion: opened on purpose, refused with a wrong password, then done with the right one.
  await page.goto("/en/account/privacy");
  await expect(page.getByTestId("delete-account-form")).toHaveCount(0);
  await page.getByTestId("delete-open").click();
  await expect(page).toHaveURL(/\/en\/account\/delete$/);
  await axe(page);
  // Another reader answers this reader's comment: that reply is not theirs to take away.
  const reply = "Placeholder reply that stays";
  const other = `e2e-stays-${stamp}@example.com`;
  const otherId = sql(
    `with u as (insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
                values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated',
                        'authenticated', ${quote(other)}, '{"display_name":"Placeholder other","age_declared":13}')
                returning id)
     select id from u`,
  );
  sql(
    `insert into public.comments (work_id, user_id, parent_id, body, status)
     select work_id, ${quote(otherId)}, id, ${quote(reply)}, 'approved'
     from public.comments where id = ${quote(commentId)}`,
  );
  const remove = page.locator('[data-testid="delete-account-form"][data-ready]');
  await remove.locator('input[name="password"]').fill(`${reader.newPassword}-wrong`);
  await remove.locator('button[type="submit"]').click();
  await expect(page.getByTestId("delete-message")).toHaveText(
    "Incorrect password. Nothing was deleted.",
  );
  await expect(remove.locator('input[name="password"]')).toHaveValue("");
  expect(sql(`select count(*) from auth.users where id = ${quote(userId)}`)).toBe("1");
  expect(sql(`select count(*) from public.comments where id = ${quote(commentId)}`)).toBe("1");

  await remove.locator('input[name="password"]').fill(reader.newPassword);
  await remove.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en#account-deleted$/);
  await expect(page.getByText("Your account has been deleted.", { exact: true })).toBeVisible();
  expect(sql(`select count(*) from public.comments where body = ${quote(reply)}`)).toBe("1");
  sql(`delete from auth.users where id = ${quote(otherId)}`);
  // The deleted reader's comment is gone from the public page at once (cache expired).
  expect(await visitorPage()).not.toContain(COMMENT);
  // The other reader left as well: no reply, so no sentence about a missing comment either.
  expect(sql("select count(*) from private.comment_gaps")).toBe("0");
  expect(await accessTokenFromCookies(page.context())).toBeNull();

  const id = quote(userId);
  expect(
    sql(`select (select count(*) from auth.users where id = ${id})
              + (select count(*) from auth.sessions where user_id = ${id})
              + (select count(*) from public.profiles where id = ${id})
              + (select count(*) from public.profile_settings where user_id = ${id})
              + (select count(*) from public.comments where user_id = ${id})
              + (select count(*) from public.reactions where user_id = ${id})
              + (select count(*) from public.comment_reports where reporter_id = ${id})
              + (select count(*) from private.rate_events where user_id = ${id})
              + (select count(*) from storage.objects where bucket_id = 'avatars' and name like ${quote(`${userId}/%`)})`),
  ).toBe("0");

  // The old session's refresh token is gone with the account.
  const stale = await fetch(`${supabaseUrl()}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: publishableKey(), "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshed.refresh_token }),
  });
  expect(stale.status).toBeGreaterThanOrEqual(400);

  await fillSignIn(page, "en", reader.email, reader.newPassword);
  await expect(message(page)).toHaveText(/Sign-in failed/);
});
