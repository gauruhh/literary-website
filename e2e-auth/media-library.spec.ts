import { expect, test, type Page } from "@playwright/test";
import { photoLike } from "../tests/support/media-fixtures";
import { answer, createWork, quote, signInWithCode, sql } from "./support";

/**
 * The media library's guarded deletion (P7-7 F) against the LOCAL stack, with fabricated pictures
 * and one placeholder work: a file that a cover, a draft or only a saved version uses cannot be
 * deleted; one that nothing uses can, after a question, together with its copies.
 */
test.describe.configure({ mode: "serial" });

const run = Date.now();
const work = {
  kind: "poem",
  lang: "en",
  title: `Placeholder library work ${run}`,
  slug: `e2e-library-${run}`,
  id: "",
};
const FIGURE = `placeholder-library-figure-${run}.png`;
const SPARE = `placeholder-library-spare-${run}.png`;
const STORAGE = "test-results/e2e-auth-library-session.json";

const idOf = (name: string) =>
  sql(`select id from public.media where filename = ${quote(name)} and role = 'original'`);
const pathsOf = (id: string) =>
  sql(
    `select private_path from public.media where id = ${quote(id)} or original_id = ${quote(id)}`,
  ).split("\n");
const stored = (paths: string[]) =>
  Number(
    sql(
      `select count(*) from storage.objects where bucket_id = 'media-private' and name in (${paths.map(quote).join(",")})`,
    ),
  );
const deletion = (page: Page) => page.getByTestId("media-delete");
const deleteButton = (page: Page) => page.getByRole("button", { name: "Delete this file" });

test("set up: a placeholder work and two shared pictures", async ({ page, context }) => {
  await signInWithCode(page);
  await page.goto("/admin/works/new");
  work.id = await createWork(page, work);
  await page.goto("/admin/media");
  const form = page.getByTestId("media-upload-form");
  await expect(form.getByRole("button", { name: "Upload" })).toBeEnabled();
  await form.getByLabel("Belongs to").selectOption({ label: "Shared image (no work)" });
  await form.getByLabel("Files").setInputFiles([
    { name: FIGURE, mimeType: "image/png", buffer: await photoLike(900, 600, "png") },
    { name: SPARE, mimeType: "image/png", buffer: await photoLike(700, 900, "png") },
  ]);
  await form.getByRole("button", { name: "Upload" }).click();
  await expect(page.locator('[data-testid="upload-list"] li[data-phase="done"]')).toHaveCount(2, {
    timeout: 120_000,
  });
  await context.storageState({ path: STORAGE });
});

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE });

  test("the library finds files by name and by use", async ({ page }) => {
    await page.goto("/admin/media");
    await page.getByLabel("Find a file by name").fill(SPARE);
    await page.getByRole("button", { name: "Search the files" }).click();
    await expect(page.getByTestId("media-item")).toHaveCount(1);
    await expect(page.getByTestId("media-item")).toContainText("not used");
    await page.getByRole("link", { name: "Clear the search" }).click();
    await expect(page).toHaveURL(/\/admin\/media$/);
    await page
      .getByRole("navigation", { name: "Files by type" })
      .getByRole("link", { name: /not used/i })
      .click();
    await expect(page.getByTestId("media-item").filter({ hasText: SPARE })).toBeVisible();
  });

  test("a picture in a draft, and one only a saved version still has, cannot be deleted", async ({
    page,
  }) => {
    await page.goto(`/admin/works/${work.id}`);
    const content = page.locator("[data-ready] .literary-editor-content:visible");
    await expect(content).toBeVisible();
    await content.click();
    await page.getByRole("button", { name: "Image", exact: true }).click();
    const panel = page.getByTestId("figure-panel");
    await panel.getByRole("radio", { name: new RegExp(FIGURE) }).check();
    await panel.getByLabel(/^Alternative text/).fill("Placeholder description.");
    await panel.getByRole("button", { name: "Insert image" }).click();
    await expect(content.locator("figure.editor-figure")).toHaveCount(1);
    const saved = page.locator("[data-testid=save-status]:visible");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(saved).toHaveText(/^Saved at /);

    const id = idOf(FIGURE);
    await page.goto(`/admin/media/${id}`);
    await expect(page.getByTestId("media-uses")).toContainText("picture in the draft");
    await expect(deletion(page)).toContainText("Only a file that nothing uses can be deleted");
    await expect(deleteButton(page)).toHaveCount(0);

    // Taken out of the draft, it is still in the version saved before.
    await page.goto(`/admin/works/${work.id}`);
    await expect(content).toBeVisible();
    await content.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Placeholder text without a picture.");
    await expect(content.locator("figure")).toHaveCount(0);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(saved).toHaveText(/^Saved at /);
    await page.goto(`/admin/media/${id}`);
    await expect(page.getByTestId("media-uses")).toContainText("in a saved version");
    await expect(page.getByTestId("media-uses")).not.toContainText("picture in the draft");
    await expect(deleteButton(page)).toHaveCount(0);
  });

  test("the server refuses a file that came into use after the page was opened", async ({
    page,
    context,
  }) => {
    const id = idOf(SPARE);
    await page.goto(`/admin/media/${id}`);
    await expect(deleteButton(page)).toBeEnabled();

    const other = await context.newPage();
    await other.goto(`/admin/media/${id}`);
    const form = other.getByTestId("shared-cover-form");
    await form.getByLabel("Use as the cover of a work").selectOption(work.id);
    await form.getByRole("button", { name: `Use as cover: ${SPARE}` }).click();
    const remove = other.getByRole("button", { name: `Remove as cover of ${work.slug}: ${SPARE}` });
    await expect(remove).toBeVisible();

    await deleteButton(page).click();
    await answer(page);
    await expect(deletion(page)).toContainText(/still used|Only a file that nothing uses/);
    expect(idOf(SPARE)).toBe(id);
    expect(stored(pathsOf(id))).toBe(pathsOf(id).length);

    // The work is a draft with a present cover: removing it does not need a question.
    await remove.click();
    await expect(remove).toHaveCount(0);
    await other.close();
  });

  test("a file that nothing uses is deleted with its copies, after a question", async ({
    page,
  }) => {
    const id = idOf(SPARE);
    const paths = pathsOf(id);
    expect(paths.length).toBeGreaterThan(1);
    await page.goto(`/admin/media/${id}`);
    await deleteButton(page).click();
    expect(await answer(page, false)).toContain("This cannot be undone.");
    expect(idOf(SPARE)).toBe(id);

    await deleteButton(page).click();
    await answer(page);
    await expect(page).toHaveURL(/\/admin\/media\?deleted=1$/);
    await expect(page.getByTestId("media-deleted")).toHaveText("The file was deleted.");
    expect(idOf(SPARE)).toBe("");
    expect(stored(paths)).toBe(0);
    // The other picture is untouched, and the old address says that the file is gone.
    expect(idOf(FIGURE)).not.toBe("");
    await page.goto(`/admin/media/${id}`);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });
});
