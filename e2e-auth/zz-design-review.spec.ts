import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { photoLike } from "../tests/support/media-fixtures";
import { LANGS, THEMES, VIEWS } from "../src/app/specimen/_specimen/content";
import { ANSWERED } from "./answered";
import {
  BASELINE,
  baselineOnly,
  captureBaseline,
  recordExpected,
  shootUrl,
} from "./design-baseline";
import { createWork, env, quote, signInWithCode, sql } from "./support";

/**
 * Phase 7 design review (design-review.yml only; skipped everywhere else). Runs last, after the
 * other specs have published their fabricated placeholder works.
 *   P7-0: search, not-found, sign-in, the reader account, an image-only work and the admin area
 *         of the current site.
 *   P7-1: every specimen page (DESIGN_SPECIMENS=1 builds only), both languages and themes.
 * Fabricated content and a generated placeholder image only; local stack only.
 */

test.describe.configure({ mode: "serial" });

const run = Date.now();
const ADMIN = "test-results/design-review-admin.json";
const imageOnly = { slug: `e2e-image-only-${run}`, title: "Placeholder image-only work", id: "" };

test("P7-0: search, not found and the reader sign-in pages", async ({ browser }) => {
  baselineOnly();
  await captureBaseline(browser, "search-results", "/ne/search?q=placeholder");
  await captureBaseline(browser, "search-no-results", "/ne/search?q=zzqxnothing");
  await captureBaseline(browser, "not-found", "/ne/works/no-such-placeholder-work");
  await captureBaseline(browser, "sign-in", "/ne/account/sign-in");
  await captureBaseline(browser, "sign-up", "/ne/account/sign-up");
});

test("P7-0: the reader account (signed in as the test reader)", async ({ browser }) => {
  baselineOnly();
  const context = await browser.newContext({ storageState: ANSWERED });
  const page = await context.newPage();
  await page.goto("/en/account/sign-in");
  const form = page.locator("form[data-ready]");
  await expect(form).toBeVisible();
  await form.locator('input[name="email"]').fill(env("E2E_READER_EMAIL"));
  await form.locator('input[name="password"]').fill(env("E2E_READER_PASSWORD"));
  await form.locator('button[type="submit"]').click();
  // The reader's saved interface language decides /ne or /en (as in analytics.spec.ts).
  const signedIn = await page
    .waitForURL(/\/(ne|en)\/account(?:\?|$)/, { timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!signedIn, "The test reader account is not available in this run.");
  const storageState = await context.storageState();
  await context.close();
  await captureBaseline(browser, "account", "/ne/account", { storageState });
});

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("[data-testid=save-status]:visible")).toHaveText(/^Saved at /);
}

test("P7-0: an image-only work, and the admin area", async ({ page, context, browser }) => {
  baselineOnly();
  test.setTimeout(600_000);
  await signInWithCode(page);

  // An image-only work (FR-07): a placeholder image with alt text, no text.
  await page.goto("/admin/works/new");
  imageOnly.id = await createWork(page, { ...imageOnly, kind: "essay", lang: "en" });

  const file = `placeholder-image-only-${run}.jpg`;
  await page.goto("/admin/media");
  const upload = page.getByTestId("media-upload-form");
  await expect(upload.getByRole("button", { name: "Upload" })).toBeEnabled();
  await upload
    .getByLabel("Belongs to")
    .selectOption({ label: `${imageOnly.title} (${imageOnly.slug})` });
  await upload
    .getByLabel("Files")
    .setInputFiles([
      { name: file, mimeType: "image/jpeg", buffer: await photoLike(1600, 1000, "jpeg") },
    ]);
  await upload.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByTestId("upload-list").locator("li").first()).toHaveAttribute(
    "data-phase",
    "done",
    { timeout: 120_000 },
  );

  await page.goto(`/admin/works/${imageOnly.id}`);
  await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
  await page.locator(".literary-editor-content:visible").click();
  await page.getByRole("button", { name: "Image", exact: true }).click();
  const panel = page.getByTestId("figure-panel");
  await panel.getByRole("radio", { name: new RegExp(file) }).check();
  await panel.getByLabel(/^Alternative text/).fill("Placeholder image: a generated test pattern.");
  await panel.getByRole("button", { name: "Insert image" }).click();
  await save(page);
  await page.goto(`/admin/works/${imageOnly.id}/preview`);
  await page.getByRole("button", { name: "Publish this version" }).click();
  await expect(page).toHaveURL(/\?published=1$/);
  expect(sql(`select status from public.works where id = ${quote(imageOnly.id)}`)).toBe(
    "published",
  );

  await captureBaseline(browser, "image-only-work", `/en/works/${imageOnly.slug}`, {
    measure: true,
  });
  await captureBaseline(browser, "writings-with-image-only", "/en/writings");
  // D3: two favourites chosen through the dashboard panel, so the home page shows the section
  // (the CI database is discarded after this last spec).
  sql(`update public.works set featured_rank = null where featured_rank is not null`);
  await page.goto("/admin");
  const favourites = page.getByTestId("favourites-panel");
  for (const choice of [imageOnly.id, { index: 1 }] as const) {
    const form = favourites.getByTestId("add-favourite");
    await form.getByLabel("Add a favourite").selectOption(choice);
    await form.getByRole("button", { name: "Add" }).click();
    await expect(favourites.getByTestId("favourite")).toHaveCount(choice === imageOnly.id ? 1 : 2);
  }
  await captureBaseline(browser, "home-final", "/en");
  // P7-4: the Collections & Series index (D9) and search's empty and filtered states (D10).
  await captureBaseline(browser, "collections-index", "/ne/collections");
  await captureBaseline(browser, "search-start", "/en/search");
  await captureBaseline(browser, "search-filtered", "/ne/search?q=placeholder&show=poetry");
  // P7-4 acceptance: Recently published, all forms and one form.
  await captureBaseline(browser, "latest", "/ne/latest");
  await captureBaseline(browser, "latest-filtered", "/en/latest?show=manga");

  // The admin area (English only), both themes: every kind of page of the Author Studio.
  await captureBaseline(browser, "admin-login", "/admin/login");
  const imageId = sql(
    `select id from public.media where role = 'original' and filename = ${quote(file)}`,
  );
  mkdirSync("test-results", { recursive: true });
  await context.storageState({ path: ADMIN });
  for (const [name, path] of [
    ["admin-dashboard", "/admin"],
    ["admin-works", "/admin/works"],
    ["admin-new-work", "/admin/works/new"],
    ["admin-editor", `/admin/works/${imageOnly.id}`],
    ["admin-work-details", `/admin/works/${imageOnly.id}#details`],
    ["admin-work-access", `/admin/works/${imageOnly.id}#access`],
    ["admin-work-history", `/admin/works/${imageOnly.id}#history`],
    ["admin-preview", `/admin/works/${imageOnly.id}/preview`],
    ["admin-media", "/admin/media"],
    ["admin-media-file", `/admin/media/${imageId}`],
    ["admin-manga-check", "/admin/media/manga-check"],
    ["admin-collections", "/admin/collections"],
    ["admin-comments", "/admin/comments"],
    ["admin-analytics", "/admin/analytics"],
    ["admin-trash", "/admin/trash"],
  ] as const) {
    await captureBaseline(browser, name, path, { storageState: ADMIN });
  }
});

test("P7-1: every specimen page, both languages and themes", async ({ browser }) => {
  test.skip(
    !BASELINE || process.env.DESIGN_SPECIMENS !== "1",
    "Specimens exist only in DESIGN_SPECIMENS=1 builds (design-review.yml).",
  );
  test.setTimeout(3_600_000);
  // Every page in every language and theme, in a fixed order. Each capture opens its own
  // isolated browser context (shootUrl), so captures running side by side share no state; the
  // sequence number lets the report restore this order, and the expected count lets it prove
  // that nothing was left out.
  const jobs = VIEWS.flatMap((view) =>
    LANGS.flatMap((lang) => THEMES.map((theme) => ({ view, lang, theme }))),
  );
  recordExpected("specimen", jobs.length);
  const workers = Math.max(1, Math.min(4, Number(process.env.DESIGN_SPECIMEN_WORKERS ?? 1) || 1));
  let next = 0;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < jobs.length) {
        const seq = next++;
        const { view, lang, theme } = jobs[seq]!;
        await shootUrl(browser, {
          kind: "specimen",
          name: view,
          url: `/specimen/${lang}/${theme}/${view}`,
          locale: lang,
          theme,
          seq,
        });
      }
    }),
  );
});
