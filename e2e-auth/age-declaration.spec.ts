import { expect, test } from "@playwright/test";
import { fits, newReader, newWork, scan } from "./readers";
import { accessTokenFromCookies, publishableKey, quote, sql, supabaseUrl } from "./support";

/**
 * An account made straight at the login service, around the registration page (owner, 2026-12-30,
 * final corrections, section 5): asked for the approved declaration before it can be used, on the
 * page and by the server; the policies, help, the data and deletion stay open. The database rules:
 * supabase/tests/310_final_corrections.test.sql. Fabricated accounts on the LOCAL stack.
 */
test.setTimeout(120_000);
const due = (id: string) =>
  sql(`select age_due || ' ' || coalesce(age_declared::text, 'none')
       from public.profile_settings where user_id = ${quote(id)}`);

test("an account without the declaration: asked once, open ways out, then everything works", async ({
  browser,
}) => {
  const work = newWork("age");
  const reader = await newReader(browser, "Placeholder Undeclared", { age: false });
  const { page } = reader;
  expect(due(reader.id)).toBe("true none");

  // Past every page: the database refuses the reaction itself.
  const token = await accessTokenFromCookies(reader.context);
  const refused = await fetch(`${supabaseUrl()}/rest/v1/reactions`, {
    method: "POST",
    headers: {
      apikey: publishableKey(),
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ work_id: work.id, user_id: reader.id, kind: "beautiful" }),
  });
  expect(refused.ok).toBe(false);

  // Asked on the site; Escape does not answer it, and an empty box is not an answer.
  await page.goto("/en");
  const dialog = page.getByTestId("terms-dialog");
  await expect(dialog.getByRole("heading", { level: 1 })).toHaveText("Please confirm your age");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await scan(page);
  await fits(page);
  await dialog.getByTestId("age-accept").click();
  await expect(dialog.getByRole("alert")).toHaveText("Tick the box to confirm your age.");
  expect(due(reader.id)).toBe("true none");

  // What must never depend on the answer.
  for (const path of ["/privacy", "/terms", "/help", "/account/privacy", "/account/delete"]) {
    await page.goto(`/en${path}`);
    await expect(page.locator("h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(dialog, path).toHaveCount(0);
  }
  await expect(page.getByTestId("export-link")).toBeVisible();

  // Contact and the author's pages elsewhere wait for it on the server.
  await page.goto("/ne/contact");
  await expect(page).toHaveURL(/\/ne\/account\/terms$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("कृपया आफ्नो उमेर पुष्टि गर्नुहोस्");
  await scan(page);
  await fits(page);
  const away = await reader.context.request.get("/go/x?lang=en", { maxRedirects: 0 });
  expect(away.headers().location ?? "").not.toMatch(/^https?:\/\/(?!127\.0\.0\.1)/);

  // The page works like the pop-up, and the answer is kept with the database's own time.
  const form = page.getByTestId("age-form");
  await form.getByRole("checkbox").check();
  await form.getByTestId("age-accept").click();
  await expect.poll(() => due(reader.id)).toBe("false 13");
  await page.goto("/en/contact");
  await expect(page).toHaveURL(/\/en\/contact$/);
  await page.goto("/en");
  await page.waitForLoadState("networkidle");
  await expect(dialog).toHaveCount(0);
  await reader.context.close();
});

test("an account from the registration page, or from before the declaration, is never asked", async ({
  browser,
}) => {
  const reader = await newReader(browser);
  expect(due(reader.id)).toBe("false 13");
  // As accounts from before migration 27 are: no declaration, and none made up for them.
  sql(`update public.profile_settings set age_declared = null, age_declared_at = null
       where user_id = ${quote(reader.id)}`);
  await reader.page.goto("/en/contact");
  await expect(reader.page).toHaveURL(/\/en\/contact$/);
  await reader.page.waitForLoadState("networkidle");
  await expect(reader.page.getByTestId("terms-dialog")).toHaveCount(0);
  expect(due(reader.id)).toBe("false none");
  await reader.context.close();
});
