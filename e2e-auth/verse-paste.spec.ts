import { expect, test, type Page } from "@playwright/test";
import { adminNav, quote, signInWithCode, sql } from "./support";

/**
 * Verse fidelity with a REAL paste (Ctrl+V from the system clipboard holding text/plain and
 * text/html, as copying from a web page or chat app does), reproducing the M4 live-check
 * flows on a Story (2026-12-03 investigation). All text is labelled placeholder (rule 1).
 * Each case logs one "VERSE-PASTE" line with the stored block types, never other content.
 */

// The live-check text: four spaces, a tab and a blank line.
const TEXT = [
  "नमुना पङ्क्ति १ (placeholder)",
  "    नमुना पङ्क्ति २ — चार खाली ठाउँ",
  "\tनमुना पङ्क्ति ३ — ट्याब ॥",
  "",
  "placeholder line four",
].join("\n");
const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// What a chat app or web page typically puts beside the plain text for a code block.
const HTML_PRE = `<pre><code>${escapeHtml(TEXT)}</code></pre>`;
// What a rich-text source puts there for separate lines.
const HTML_PARAGRAPHS = TEXT.split("\n")
  .map((line) => `<p>${escapeHtml(line) || "<br>"}</p>`)
  .join("");

test.describe.configure({ mode: "serial" });
test.use({ permissions: ["clipboard-read", "clipboard-write"] });

type Block = { type: string; content?: { text?: string }[] };

function stored(slug: string): Block[] {
  const row = sql(
    `select d.doc::text from public.work_drafts d join public.works w on w.id = d.work_id where w.slug = ${quote(slug)}`,
  );
  return (JSON.parse(row) as { content: Block[] }).content;
}

async function newStory(page: Page, slug: string) {
  await adminNav(page, "Works").click();
  await page.getByRole("link", { name: "New work" }).click();
  await expect(page.locator("form[data-ready]:visible")).toBeVisible();
  await page.getByLabel("Form").selectOption("story");
  await page.getByLabel("Language of the text").selectOption("ne");
  await page.getByLabel("Title").fill(`Placeholder ${slug}`);
  await page.getByLabel("Web address").fill(slug);
  await page.getByRole("button", { name: "Create and open the editor" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/[0-9a-f-]{36}$/);
  await expect(page.locator("[data-ready] .literary-editor-content")).toBeVisible();
}

async function realPaste(page: Page, html: string | null) {
  await page.evaluate(
    async ([text, markup]) => {
      const parts: Record<string, Blob> = {
        "text/plain": new Blob([text], { type: "text/plain" }),
      };
      if (markup) parts["text/html"] = new Blob([markup], { type: "text/html" });
      await navigator.clipboard.write([new ClipboardItem(parts)]);
    },
    [TEXT, html] as const,
  );
  await page.keyboard.press("ControlOrMeta+V");
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("save-status")).toHaveText(/^Saved at /);
}

function report(name: string, blocks: Block[], versePressed?: string | null) {
  const types = blocks.map((block) => block.type).join(",");
  const exact = blocks.length === 1 && blocks[0]!.content?.[0]?.text === TEXT;
  console.warn(
    `VERSE-PASTE ${name}: blocks=[${types}] exact=${exact} versePressed=${versePressed ?? "-"}`,
  );
  return exact;
}

test.beforeEach(async ({ page }) => {
  await signInWithCode(page);
});

for (const [name, html] of [
  ["plain-text-only", null],
  ["with-html-pre", HTML_PRE],
  ["with-html-paragraphs", HTML_PARAGRAPHS],
] as const) {
  test(`Verse first, then a real paste (${name}) keeps the text exactly`, async ({ page }) => {
    const slug = `e2e-verse-paste-${name}-${Date.now()}`;
    await newStory(page, slug);
    await page.locator(".literary-editor-content").click();
    const verse = page.getByRole("button", { name: "Verse" });
    await verse.click();
    await expect(verse).toHaveAttribute("aria-pressed", "true");
    await realPaste(page, html);
    await save(page);
    expect.soft(report(`verse-then-paste/${name}`, stored(slug), "true")).toBe(true);
  });
}

test("live-check redo: paragraphs, Ctrl+A, Delete, Verse, paste", async ({ page }) => {
  const slug = `e2e-verse-redo-${Date.now()}`;
  await newStory(page, slug);
  const content = page.locator(".literary-editor-content");
  await content.click();
  await realPaste(page, HTML_PRE); // first attempt: Verse not chosen
  await save(page);
  report("paste-into-paragraphs", stored(slug));

  await content.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  const verse = page.getByRole("button", { name: "Verse" });
  await verse.click();
  const pressed = await verse.getAttribute("aria-pressed");
  await realPaste(page, HTML_PRE);
  await save(page);
  expect.soft(report("redo-select-all-delete-verse-paste", stored(slug), pressed)).toBe(true);
});

test("paste first, then select all and choose Verse", async ({ page }) => {
  const slug = `e2e-verse-after-${Date.now()}`;
  await newStory(page, slug);
  const content = page.locator(".literary-editor-content");
  await content.click();
  await realPaste(page, HTML_PRE);
  await page.keyboard.press("ControlOrMeta+A");
  const verse = page.getByRole("button", { name: "Verse" });
  await verse.click();
  const pressed = await verse.getAttribute("aria-pressed");
  await save(page);
  report("paste-then-verse", stored(slug), pressed); // informational: shows what the button does
});
