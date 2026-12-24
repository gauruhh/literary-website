import { existsSync, mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { photoLike } from "../tests/support/media-fixtures";
import { quote, signInWithCode, sql } from "./support";
import { captureBaseline } from "./design-baseline";

/**
 * FR-07 (image with caption) and FR-19 (translation links) against the LOCAL stack, with
 * migration 16. Fabricated placeholder works and generated images only; never run against a
 * hosted project. Owner decisions F1 to F4 and T1 to T4 (2026-12-13).
 */

const run = Date.now();
const original = {
  slug: `e2e-fig-en-${run}`,
  title: "Placeholder figure work (English)",
  lang: "en",
  id: "",
};
const translation = {
  slug: `e2e-fig-ne-${run}`,
  title: "नमुना अनुवाद (placeholder translation)",
  lang: "ne",
  id: "",
};
const IMAGE = `placeholder-figure-${run}.jpg`;
const STORAGE = "test-results/e2e-auth-figures-session.json";
const BASE = `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;

test.describe.configure({ mode: "serial" });

const state = { imageId: "", copies: [] as string[] };

async function createWork(page: Page, work: typeof original) {
  await page.goto("/admin/works/new");
  await expect(page.locator("form[data-ready]:visible")).toBeVisible();
  await page.getByLabel("Form").selectOption("poem");
  await page.getByLabel("Language of the text").selectOption(work.lang);
  await page.getByLabel("Title", { exact: true }).fill(work.title);
  await page.getByLabel("Web address").fill(work.slug);
  await page.getByRole("button", { name: "Create and open the editor" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/[0-9a-f-]{36}$/);
  work.id = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
  await page.locator(".literary-editor-content:visible").click();
  await page.keyboard.type("Placeholder line one.");
  await save(page);
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("[data-testid=save-status]:visible")).toHaveText(/^Saved at /);
}

async function publish(page: Page, workId: string) {
  await page.goto(`/admin/works/${workId}/preview`);
  await page.getByRole("button", { name: "Publish this version" }).click();
  await expect(page).toHaveURL(/\?published=1$/);
}

/** A page as a visitor with no cookies. */
async function visitor(browser: Browser, path: string) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto(path);
  return { page, context };
}

const anonymousStatus = async (path: string) =>
  (await fetch(`${BASE}${path}`, { redirect: "manual" })).status;

const draftDoc = (workId: string) =>
  JSON.parse(sql(`select doc::text from public.work_drafts where work_id = ${quote(workId)}`));

test("set up: two placeholder works and an image of the first", async ({ page, context }) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await signInWithCode(page);
  await createWork(page, original);
  await createWork(page, translation);

  await page.goto("/admin/media");
  const form = page.getByTestId("media-upload-form");
  await expect(form.getByRole("button", { name: "Upload" })).toBeEnabled();
  await form
    .getByLabel("Belongs to")
    .selectOption({ label: `${original.title} (${original.slug})` });
  await form
    .getByLabel("Files")
    .setInputFiles([
      { name: IMAGE, mimeType: "image/jpeg", buffer: await photoLike(1600, 1000, "jpeg") },
    ]);
  await form.getByRole("button", { name: "Upload" }).click();
  const row = page.getByTestId("upload-list").locator("li").first();
  await expect(row).toHaveAttribute("data-phase", "done", { timeout: 120_000 });
  state.imageId = sql(
    `select id from public.media where filename = ${quote(IMAGE)} and role = 'original'`,
  );
  state.copies = sql(
    `select id from public.media where original_id = ${quote(state.imageId)} order by width`,
  ).split("\n");
  expect(state.copies.length).toBeGreaterThan(0);
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });
});

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE });
  test.beforeEach(({ page }) => {
    page.on("dialog", (dialog) => void dialog.accept());
  });

  test("FR-07: an image is inserted with alt text and a caption; alt text is required (F1)", async ({
    page,
  }) => {
    await page.goto(`/admin/works/${original.id}`);
    await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
    await page.locator(".literary-editor-content:visible").click();
    await page.keyboard.press("End");
    await page.getByRole("button", { name: "Image", exact: true }).click();
    const panel = page.getByTestId("figure-panel");
    await panel.getByRole("radio", { name: new RegExp(IMAGE) }).check();

    // Without alt text and not decorative: refused in the editor.
    await panel.getByLabel(/^Alternative text/).fill("");
    await panel.getByRole("button", { name: "Insert image" }).click();
    await expect(panel.getByRole("alert")).toContainText("Describe the image");

    await panel.getByLabel(/^Alternative text/).fill("Placeholder description of the image.");
    await panel.getByRole("button", { name: "Insert image" }).click();
    const figure = page.locator(".literary-editor-content figure.editor-figure");
    await expect(figure).toHaveCount(1);
    await expect(figure.locator("img")).toHaveAttribute("src", /^\/media\/[0-9a-f-]{36}$/);
    // The administrator's editor loads a served copy (never the original).
    await expect
      .poll(() => figure.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await figure.locator("figcaption").click();
    await page.keyboard.type("Placeholder caption.");
    await save(page);

    const doc = draftDoc(original.id);
    const node = doc.content.find((block: { type: string }) => block.type === "figure");
    expect(node.attrs).toEqual({
      mediaId: state.imageId,
      alt: "Placeholder description of the image.",
      decorative: false,
    });
    expect(node.content).toEqual([{ type: "text", text: "Placeholder caption." }]);
  });

  test("FR-07: the preview shows the figure; publishing records it; visitors get copies, never the original", async ({
    page,
    browser,
  }) => {
    await page.goto(`/admin/works/${original.id}/preview`);
    const preview = page.getByTestId("preview");
    await expect(preview.locator("figure img")).toHaveAttribute(
      "alt",
      "Placeholder description of the image.",
    );
    await expect(page.getByTestId("figure-problems")).toHaveCount(0);
    await publish(page, original.id);
    expect(
      sql(
        `select array_to_string(published_media_ids, ',') from public.works where id = ${quote(original.id)}`,
      ),
    ).toBe(state.imageId);

    const { page: reader, context } = await visitor(browser, `/en/works/${original.slug}`);
    const figure = reader.locator("figure.doc-figure");
    await expect(figure.locator("img")).toHaveAttribute(
      "alt",
      "Placeholder description of the image.",
    );
    await expect(figure.locator("figcaption")).toHaveText("Placeholder caption.");
    const src = await figure.locator("img").getAttribute("src");
    expect(state.copies.map((id) => `/media/${id}`)).toContain(src);
    expect(await anonymousStatus(src!)).toBe(200);
    expect(await anonymousStatus(`/media/${state.imageId}`)).toBe(404);
    const axe = await new AxeBuilder({ page: reader }).include("figure.doc-figure").analyze();
    expect(axe.violations).toEqual([]);
    await context.close();
  });

  test("FR-07: decorative images have empty alt text; the database refuses missing alt text", async ({
    page,
    browser,
  }) => {
    await page.goto(`/admin/works/${original.id}`);
    await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
    await page.locator(".literary-editor-content figure figcaption").click();
    await page.getByRole("button", { name: "Image", exact: true }).click();
    const panel = page.getByTestId("figure-panel");
    await panel.getByLabel(/^Decorative/).check();
    await expect(panel.getByLabel(/^Alternative text/)).toBeDisabled();
    await panel.getByRole("button", { name: "Update image" }).click();
    await save(page);
    expect(
      draftDoc(original.id).content.find((b: { type: string }) => b.type === "figure").attrs,
    ).toEqual({
      mediaId: state.imageId,
      alt: "",
      decorative: true,
    });
    await publish(page, original.id);
    const { page: reader, context } = await visitor(browser, `/en/works/${original.slug}`);
    await expect(reader.locator("figure.doc-figure img")).toHaveAttribute("alt", "");
    await context.close();

    // A draft whose figure has neither alt text nor "decorative" (written directly, as an
    // older or tampered draft could be): the preview names the problem and publishing fails.
    const doc = draftDoc(original.id);
    const figureNode = doc.content.find((b: { type: string }) => b.type === "figure");
    figureNode.attrs = { ...figureNode.attrs, decorative: false, alt: "" };
    sql(
      `update public.work_drafts set doc = ${quote(JSON.stringify(doc))}::jsonb, version = version + 1 where work_id = ${quote(original.id)}`,
    );
    await page.goto(`/admin/works/${original.id}/preview`);
    await expect(page.getByTestId("figure-problems")).toContainText(
      "Image 1 needs alternative text, or must be marked decorative.",
    );
    await page.getByRole("button", { name: "Publish this version" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Image 1 needs alternative text" }),
    ).toBeVisible();
    expect(sql(`select status from public.works where id = ${quote(original.id)}`)).toBe(
      "published",
    );
  });

  test("FR-19: a draft can be linked; readers see only listed partners, both ways (T1 to T3)", async ({
    page,
    browser,
  }) => {
    await page.goto(`/admin/works/${original.id}`);
    const panel = page.getByTestId("translations-panel");
    await expect(panel).toContainText("not linked");
    const form = panel.getByTestId("link-translation");
    await form.getByLabel("Link with another work").selectOption({ value: translation.id });
    await form.getByLabel(/This work is the original/).check();
    await form.getByRole("button", { name: "Link" }).click();
    await expect(panel.getByRole("status").filter({ hasText: "Linked." })).toBeVisible();
    expect(
      sql(
        `select string_agg(coalesce(translation_group::text, '-'), ',' order by lang) from public.works where id in (${quote(original.id)}, ${quote(translation.id)})`,
      ),
    ).toBe(`${original.id},${original.id}`);
    expect(
      sql(
        `select count(*) from public.audit_log where action = 'work.translation_linked' and entity_id = ${quote(translation.id)}`,
      ),
    ).toBe("1");

    // The translation is still a draft: readers see no link.
    const first = await visitor(browser, `/en/works/${original.slug}`);
    await expect(first.page.getByTestId("translation-links")).toHaveCount(0);
    await first.context.close();

    await publish(page, translation.id);
    const en = await visitor(browser, `/en/works/${original.slug}`);
    const links = en.page.getByTestId("translation-links");
    await expect(links).toContainText("Also in Nepali:");
    await expect(links.getByRole("link")).toHaveAttribute("href", `/en/works/${translation.slug}`);
    await expect(links.locator("[lang=ne]")).toHaveText(translation.title);
    const ld = await en.page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.join("\n")).toContain('"workTranslation"');
    expect(
      await en.page
        .locator('link[rel="alternate"][hreflang]')
        .evaluateAll(
          (els, slug) =>
            els.map((el) => el.getAttribute("href") ?? "").filter((href) => href.includes(slug)),
          translation.slug,
        ),
    ).toEqual([]);
    await en.context.close();

    const ne = await visitor(browser, `/ne/works/${translation.slug}`);
    await expect(ne.page.getByTestId("translation-links")).toContainText("अङ्ग्रेजीबाट अनुवाद:");
    await expect(ne.page.getByTestId("translation-links").locator("[lang=en]")).toHaveText(
      original.title,
    );
    await ne.context.close();

    // Phase 7 P7-0 (design-review workflow only): a figure with a caption, and translation links.
    await captureBaseline(browser, "figure-and-translation", `/en/works/${original.slug}`, {
      measure: true,
    });
    await captureBaseline(browser, "translation-partner", `/ne/works/${translation.slug}`);
  });

  test("FR-19: Trash keeps the link but hides the partner; the link can be removed (T2)", async ({
    page,
    browser,
  }) => {
    await page.goto(`/admin/works/${translation.id}`);
    await page.getByRole("button", { name: "Move to Trash" }).click();
    await expect
      .poll(() =>
        sql(`select deleted_at is not null from public.works where id = ${quote(translation.id)}`),
      )
      .toBe("t");
    expect(
      sql(`select translation_group from public.works where id = ${quote(translation.id)}`),
    ).toBe(original.id);
    const en = await visitor(browser, `/en/works/${original.slug}`);
    await expect(en.page.getByTestId("translation-links")).toHaveCount(0);
    await en.context.close();

    await page.goto(`/admin/works/${original.id}`);
    const panel = page.getByTestId("translations-panel");
    await expect(panel).toContainText("in Trash");
    await panel.getByRole("button", { name: `Remove the link to ${translation.title}` }).click();
    await expect
      .poll(() =>
        sql(
          `select coalesce(string_agg(id::text, ','), '') from public.works where translation_group = ${quote(original.id)}`,
        ),
      )
      .toBe("");
    expect(
      sql(
        `select count(*) from public.audit_log where action = 'work.translation_unlinked' and entity_id = ${quote(translation.id)}`,
      ),
    ).toBe("1");
  });

  test("FR-07: unpublishing withdraws the figure's copies at once", async ({ page }) => {
    // Restore a valid figure first (the previous test left the draft without alt text).
    const doc = draftDoc(original.id);
    const figureNode = doc.content.find((b: { type: string }) => b.type === "figure");
    figureNode.attrs = { ...figureNode.attrs, decorative: true, alt: "" };
    sql(
      `update public.work_drafts set doc = ${quote(JSON.stringify(doc))}::jsonb, version = version + 1 where work_id = ${quote(original.id)}`,
    );
    const copy = `/media/${state.copies[0]}`;
    expect(await anonymousStatus(copy)).toBe(200);
    await page.goto(`/admin/works/${original.id}`);
    await page.getByRole("button", { name: "Unpublish" }).click();
    await expect
      .poll(() => sql(`select status from public.works where id = ${quote(original.id)}`))
      .toBe("draft");
    expect(await anonymousStatus(copy)).toBe(404);
  });
});
