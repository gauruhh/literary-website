import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { PLACEHOLDER_VERSE_NE } from "../src/lib/content/doc/fixtures";
import { adminNav, pastePlainText, quote, signInWithCode, sql } from "./support";

/**
 * Phase 3 milestone 2 in a real browser against the local stack: create a work, write in the
 * literary editor, save, and read the stored draft back from Postgres byte for byte
 * (CLAUDE.md rule 2). Runs after admin-auth.spec.ts, which enrols the administrator's TOTP.
 * All text is labelled placeholder (rule 1).
 */

const slug = `e2e-placeholder-${Date.now()}`;
const title = "नमुना कविता (placeholder)";
// Typed into a prose paragraph: nothing here may be turned into smart quotes or dashes.
const TYPED_PROSE = `Placeholder "straight" 'quotes' -- dashes ... (c) 1/2`;
const TYPED_VERSE_TAIL = "\n\n    placeholder typed line";

test.describe.configure({ mode: "serial" });

function storedDraft(): {
  title: string;
  doc: { content: { type: string; content?: { text?: string }[] }[] };
} {
  const row = sql(
    `select json_build_object('title', d.title, 'doc', d.doc)::text from public.work_drafts d join public.works w on w.id = d.work_id where w.slug = ${quote(slug)}`,
  );
  return JSON.parse(row);
}

test("create a work, write verse and prose, save, and read it back exactly", async ({ page }) => {
  const cspViolations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text()))
      cspViolations.push(message.text());
  });

  await signInWithCode(page);

  await adminNav(page, "Works").click();
  await expect(page).toHaveURL(/\/admin\/works$/);
  await page.getByRole("link", { name: "New work" }).click();
  // Next keeps the previous page (hidden) after client navigation, so match visible forms only.
  await expect(page.locator("form[data-ready]:visible")).toBeVisible();
  await page.getByLabel("Form").selectOption("poem");
  await page.getByLabel("Language of the text").selectOption("ne");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Web address").fill(slug);
  await page.getByRole("button", { name: "Create and open the editor" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/[0-9a-f-]{36}$/);

  const content = page.locator(".literary-editor-content");
  await expect(page.locator("[data-ready] .literary-editor-content")).toBeVisible();
  await expect(content).toHaveAttribute("lang", "ne");
  await expect(page.getByTestId("word-count")).toHaveText("0 words");

  // Prose: input rules are off, so the typed characters are stored unchanged.
  await content.click();
  await page.keyboard.type(TYPED_PROSE);
  await page.keyboard.press("Enter");

  // Verse: paste keeps every space, tab and blank line; Enter inserts a line break.
  await page.getByRole("button", { name: "Verse" }).click();
  await pastePlainText(page, PLACEHOLDER_VERSE_NE);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("    placeholder typed line");
  // Ctrl/⌘+Enter leaves the verse for a new paragraph.
  await page.keyboard.press("ControlOrMeta+Enter");
  await page.keyboard.type("end");

  await expect(page.getByTestId("word-count")).not.toHaveText("0 words");

  // Distraction-free mode opens and Escape closes it.
  await page.getByRole("button", { name: "Distraction-free" }).click();
  await expect(page.locator("[data-focus-mode]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-focus-mode]")).toHaveCount(0);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("save-status")).toHaveText(/^Saved at /);

  const draft = storedDraft();
  expect(draft.title).toBe(title);
  expect(draft.doc.content.map((block) => block.type)).toEqual(["paragraph", "verse", "paragraph"]);
  expect(draft.doc.content[0]!.content![0]!.text).toBe(TYPED_PROSE);
  expect(draft.doc.content[1]!.content![0]!.text).toBe(PLACEHOLDER_VERSE_NE + TYPED_VERSE_TAIL);
  expect(draft.doc.content[2]!.content![0]!.text).toBe("end");

  // Reopening shows the same text.
  await page.reload();
  await expect(page.locator("[data-ready] .literary-editor-content")).toBeVisible();
  expect(await page.locator(".literary-editor-content .verse").textContent()).toBe(
    PLACEHOLDER_VERSE_NE + TYPED_VERSE_TAIL,
  );
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-state", "idle");
  await expect(page.getByTestId("save-status")).toHaveText(/^Saved at /);

  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(axe.violations.map((violation) => violation.id)).toEqual([]);
  expect(cspViolations).toEqual([]);

  await adminNav(page, "Works").click();
  await expect(page.getByTestId("works")).toContainText(title);
});

test("the server refuses an invalid title and keeps the stored draft", async ({ page }) => {
  await signInWithCode(page);
  await page.goto("/admin/works");
  await page.getByRole("link", { name: title }).click();
  await expect(page.locator("[data-ready] .literary-editor-content")).toBeVisible();

  await page.getByLabel("Title").fill(" leading space");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("save-status")).toHaveText(
    "Save failed: Remove spaces at the start or end of the title.",
  );
  expect(storedDraft().title).toBe(title);
});
