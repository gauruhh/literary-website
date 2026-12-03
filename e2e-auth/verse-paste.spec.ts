import { existsSync, mkdirSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { adminNav, quote, signInWithCode, sql } from "./support";

/**
 * Formatting fidelity of pasted text (M4 live-check investigation 2026-12-03, OI-27, owner
 * decision "show as stored"). Uses REAL pastes (Ctrl+V from the system clipboard holding
 * text/plain, alone or with text/html as web pages and chat apps provide) and checks both the
 * stored document and what is actually rendered: computed CSS and measured line positions in
 * the editor, the preview and the Nepali and English public pages. All text is labelled
 * placeholder (rule 1); every work is created here, in the CI database only.
 */

const STORAGE = "test-results/verse-paste-admin.json";
const NO_SESSION = { cookies: [], origins: [] };
const CLIPBOARD = ["clipboard-read", "clipboard-write"];

// The live-check text: four spaces, a tab and a blank line.
const TEXT = [
  "नमुना पङ्क्ति १ (placeholder)",
  "    नमुना पङ्क्ति २ — चार खाली ठाउँ",
  "\tनमुना पङ्क्ति ३ — ट्याब ॥",
  "",
  "placeholder line four",
].join("\n");
// Mixed languages, Devanagari conjuncts and punctuation, two blank lines in a row, leading
// and trailing spaces, two tabs, runs of spaces.
const TEXT_MIXED = [
  "नमुना mixed line (placeholder) — “उद्धरण” ‘x’ …",
  "  two leading spaces, trailing  ",
  "\t\tदुई ट्याब ॥ । क्ष त्र ज्ञ",
  "",
  "",
  "after two blank lines    and four inner spaces",
].join("\n");
// Ordinary prose: paragraphs separated by single blank lines, nothing else.
const PROSE = "Placeholder paragraph one.\n\nनमुना अनुच्छेद दुई।\n\nPlaceholder paragraph three.";

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const htmlPre = (text: string) => `<pre><code>${escapeHtml(text)}</code></pre>`;
const htmlParagraphs = (text: string) =>
  text
    .split("\n")
    .map((line) => `<p>${escapeHtml(line) || "<br>"}</p>`)
    .join("");

type Source = "plain" | "html-pre" | "html-paragraphs";
const SOURCES: Source[] = ["plain", "html-pre", "html-paragraphs"];

type Block = { type: string; content?: { text?: string }[] };
const work = (name: string) => `e2e-paste-${name}-${Date.now()}`;

/* ── Database (CI stack) ──────────────────────────────────────────────────────────────── */

function stored(slug: string): Block[] {
  const row = sql(
    `select d.doc::text from public.work_drafts d join public.works w on w.id = d.work_id where w.slug = ${quote(slug)}`,
  );
  return (JSON.parse(row) as { content: Block[] }).content;
}
const draftVersion = (slug: string) =>
  sql(
    `select d.version from public.work_drafts d join public.works w on w.id = d.work_id where w.slug = ${quote(slug)}`,
  );
const texts = (blocks: Block[]) =>
  blocks.map((block) => `${block.type}:${(block.content ?? []).map((t) => t.text).join("")}`);

/* ── Browser helpers ──────────────────────────────────────────────────────────────────── */

const editorContent = (page: Page) => page.locator(".literary-editor-content:visible");
/** The editor's document markup without the "Start writing…" hint (a display decoration). */
const editorHtml = async (page: Page) =>
  (await editorContent(page).innerHTML())
    .replace(/ data-placeholder="[^"]*"/g, "")
    .replace(/ class="is-empty"/g, "");
const question = (page: Page) =>
  page.getByRole("dialog", { name: "Keep the formatting of this text?" });

async function createStory(page: Page, slug: string) {
  await page.goto("/admin/works");
  await page.getByRole("link", { name: "New work" }).click();
  await expect(page.locator("form[data-ready]:visible")).toBeVisible();
  await page.getByLabel("Form").selectOption("story");
  await page.getByLabel("Language of the text").selectOption("ne");
  await page.getByLabel("Title").fill(`Placeholder ${slug}`);
  await page.getByLabel("Web address").fill(slug);
  await page.getByRole("button", { name: "Create and open the editor" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/[0-9a-f-]{36}$/);
  await expect(page.locator("[data-ready] .literary-editor-content:visible")).toBeVisible();
  return new URL(page.url()).pathname.split("/").pop()!;
}

/** A real paste: the system clipboard holds the text (and HTML), then Ctrl+V. */
async function realPaste(page: Page, text: string, source: Source) {
  const html =
    source === "html-pre"
      ? htmlPre(text)
      : source === "html-paragraphs"
        ? htmlParagraphs(text)
        : null;
  await page.evaluate(
    async ([plain, markup]) => {
      const parts: Record<string, Blob> = {
        "text/plain": new Blob([plain], { type: "text/plain" }),
      };
      if (markup) parts["text/html"] = new Blob([markup], { type: "text/html" });
      await navigator.clipboard.write([new ClipboardItem(parts)]);
    },
    [text, html] as const,
  );
  await page.keyboard.press("ControlOrMeta+V");
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("[data-testid=save-status]:visible")).toHaveText(/^Saved at /);
}

/** Back into the editor at the end of the text (Save moves the focus to its button). */
async function focusEnd(page: Page) {
  await editorContent(page).click();
  await page.keyboard.press("ControlOrMeta+End");
}

async function chooseVerseFirst(page: Page) {
  await editorContent(page).click();
  const verse = page.getByRole("button", { name: "Verse" });
  await verse.click();
  await expect(verse).toHaveAttribute("aria-pressed", "true");
}

type Layout = {
  text: string;
  whiteSpace: string;
  tabSize: string;
  /** Per line: the position of its first visible character, or null for a blank line. */
  lines: ({ x: number; y: number } | null)[];
};

/** What the browser actually rendered: computed CSS and measured line positions. */
async function layoutOf(block: Locator): Promise<Layout> {
  // Measure only once the block is laid out: streamed content can be in the document before
  // it is visible (Admin auth run 47129129937 measured an indent of exactly 0 that way).
  await expect(block).toBeVisible();
  return block.evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const chars: { node: Text; offset: number }[] = [];
    let text = "";
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const value = node.nodeValue ?? "";
      for (let i = 0; i < value.length; i += 1) chars.push({ node: node as Text, offset: i });
      text += value;
    }
    const lines: ({ x: number; y: number } | null)[] = [];
    let start = 0;
    for (const line of text.split("\n")) {
      const first = line.search(/\S/);
      if (first < 0) lines.push(null);
      else {
        const { node, offset } = chars[start + first]!;
        const range = document.createRange();
        range.setStart(node, offset);
        range.setEnd(node, offset + 1);
        const rect = range.getBoundingClientRect();
        lines.push({ x: rect.left, y: rect.top });
      }
      start += line.length + 1;
    }
    const style = getComputedStyle(element);
    return { text, whiteSpace: style.whiteSpace, tabSize: style.tabSize, lines };
  });
}

/** The live-check verse is visibly laid out as authored. */
function expectLiveCheckLayout(layout: Layout, where: string) {
  const [one, two, three, blank, four] = layout.lines;
  expect(layout.text, where).toBe(TEXT);
  expect(blank, `${where}: line 4 is blank`).toBeNull();
  expect(two!.x - one!.x, `${where}: four spaces indent line 2`).toBeGreaterThan(8);
  expect(three!.x - one!.x, `${where}: the tab indents line 3`).toBeGreaterThan(8);
  expect(Math.abs(four!.x - one!.x), `${where}: line 5 starts at the margin`).toBeLessThan(1);
  const step = two!.y - one!.y;
  expect(step, `${where}: one line apart`).toBeGreaterThan(0);
  expect(four!.y - three!.y, `${where}: the blank line takes a line`).toBeGreaterThan(step * 1.6);
}

async function publicPage(page: Page, path: string) {
  const context = await page.context().browser()!.newContext({ storageState: NO_SESSION });
  const visitor = await context.newPage();
  const response = await visitor.goto(path);
  return { visitor, status: response?.status(), close: () => context.close() };
}

test.describe.configure({ mode: "serial" });

test("sign in once for the paste tests", async ({ page, context }) => {
  await signInWithCode(page);
  await expect(adminNav(page, "Works")).toBeVisible();
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });
});

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE, permissions: CLIPBOARD });
  test.beforeEach(({ page }) => {
    page.on("dialog", (dialog) => void dialog.accept()); // "leave with unsaved changes?"
  });

  for (const source of SOURCES) {
    test(`Verse first, then paste (${source}): no question, stored exactly`, async ({ page }) => {
      const slug = work(`verse-first-${source}`);
      await createStory(page, slug);
      await chooseVerseFirst(page);
      await realPaste(page, TEXT_MIXED, source);
      await expect(question(page)).toHaveCount(0);
      await save(page);
      expect(texts(stored(slug))).toEqual([`verse:${TEXT_MIXED}`]);
    });
  }

  test("ordinary pastes are never interrupted", async ({ page }) => {
    const slug = work("ordinary");
    await createStory(page, slug);
    await editorContent(page).click();
    await realPaste(page, PROSE, "plain");
    await expect(question(page)).toHaveCount(0);
    await page.keyboard.press("Enter");
    await realPaste(page, "    placeholder single line", "plain");
    await expect(question(page)).toHaveCount(0);
    await save(page);
    expect(texts(stored(slug))).toEqual([
      "paragraph:Placeholder paragraph one.",
      "paragraph:नमुना अनुच्छेद दुई।",
      "paragraph:Placeholder paragraph three.",
      "paragraph:    placeholder single line",
    ]);
  });

  test("the question comes first; Cancel and Escape change nothing", async ({ page }) => {
    const slug = work("cancel");
    await createStory(page, slug);
    await editorContent(page).click();
    await page.keyboard.type("placeholder before");
    await save(page);
    await focusEnd(page);
    const before = await editorHtml(page);
    const version = draftVersion(slug);

    for (const how of ["button", "escape"] as const) {
      await realPaste(page, TEXT, "plain");
      await expect(question(page)).toBeVisible();
      await expect(question(page)).toContainText("5 lines");
      await expect(question(page)).toContainText("Blank lines between lines are removed");
      // Nothing has changed while the question is open, not even after autosave's delay.
      await page.waitForTimeout(1_500);
      expect(await editorHtml(page)).toBe(before);
      if (how === "button") await question(page).getByRole("button", { name: "Cancel" }).click();
      else await page.keyboard.press("Escape");
      await expect(question(page)).toHaveCount(0);
      await expect(editorContent(page)).toBeFocused();
      expect(await editorHtml(page)).toBe(before);
    }
    await page.waitForTimeout(1_500);
    expect(draftVersion(slug)).toBe(version);
    expect(texts(stored(slug))).toEqual(["paragraph:placeholder before"]);
  });

  for (const source of SOURCES) {
    test(`keep the formatting (${source}): exact verse by keyboard; autosave; undo`, async ({
      page,
    }) => {
      const slug = work(`keep-${source}`);
      await createStory(page, slug);
      await editorContent(page).click();
      await page.keyboard.type("placeholder before");
      await page.keyboard.press("Enter");
      await save(page);
      await focusEnd(page);
      const before = await editorHtml(page);

      await realPaste(page, TEXT_MIXED, source);
      const keep = question(page).getByRole("button", { name: "Keep the formatting (Verse)" });
      await expect(keep).toBeFocused(); // keyboard: the default choice has focus
      await page.keyboard.press("Enter");
      await expect(question(page)).toHaveCount(0);
      await expect(editorContent(page)).toBeFocused();

      // Autosave alone (no Save click) stores the verse exactly.
      await expect
        .poll(() => texts(stored(slug)), { timeout: 15_000 })
        .toEqual(["paragraph:placeholder before", `verse:${TEXT_MIXED}`]);

      // One undo step restores the document as it was before the paste.
      await page.keyboard.press("ControlOrMeta+Z");
      await expect.poll(() => editorHtml(page)).toBe(before);
      await expect
        .poll(() => texts(stored(slug)), { timeout: 15_000 })
        .toEqual(["paragraph:placeholder before", "paragraph:"]);
    });
  }

  test("paste as prose: chosen by keyboard, lines become paragraphs; undo", async ({ page }) => {
    const slug = work("prose");
    await createStory(page, slug);
    await editorContent(page).click();
    await realPaste(page, TEXT, "plain");
    await expect(question(page)).toBeVisible();
    await page.keyboard.press("Tab"); // from "Keep the formatting" to "Paste as prose"
    await expect(question(page).getByRole("button", { name: "Paste as prose" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(question(page)).toHaveCount(0);
    await save(page);
    // As explained in the question: the blank line is gone; spaces and tab stay (plain text).
    expect(texts(stored(slug))).toEqual([
      "paragraph:नमुना पङ्क्ति १ (placeholder)",
      "paragraph:    नमुना पङ्क्ति २ — चार खाली ठाउँ",
      "paragraph:\tनमुना पङ्क्ति ३ — ट्याब ॥",
      "paragraph:placeholder line four",
    ]);
    await focusEnd(page);
    await page.keyboard.press("ControlOrMeta+Z");
    await save(page);
    expect(stored(slug).every((block) => !block.content)).toBe(true);
  });

  test("paste as prose from a formatted page (html-pre): no verse, nothing silent", async ({
    page,
  }) => {
    const slug = work("prose-html");
    await createStory(page, slug);
    await editorContent(page).click();
    await realPaste(page, TEXT, "html-pre");
    await expect(question(page)).toBeVisible();
    await question(page).getByRole("button", { name: "Paste as prose" }).click();
    await save(page);
    const blocks = stored(slug);
    expect(blocks.every((block) => block.type === "paragraph")).toBe(true);
    expect(blocks.map((block) => block.content?.[0]?.text ?? "").join("")).toContain("नमुना");
  });

  test("the live-check redo (Ctrl+A, Delete, Verse, paste) is exact", async ({ page }) => {
    const slug = work("redo");
    await createStory(page, slug);
    await editorContent(page).click();
    await realPaste(page, TEXT, "html-pre");
    await question(page).getByRole("button", { name: "Paste as prose" }).click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.press("Delete");
    await page.getByRole("button", { name: "Verse" }).click();
    await expect(page.getByRole("button", { name: "Verse" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await realPaste(page, TEXT, "html-pre");
    await expect(question(page)).toHaveCount(0);
    await save(page);
    expect(texts(stored(slug))).toEqual([`verse:${TEXT}`]);
  });

  test("editor, preview and /ne and /en pages show the same text the same way", async ({
    page,
  }) => {
    const slug = work("consistency");
    const id = await createStory(page, slug);
    await editorContent(page).click();
    // A verse kept by the question, then a prose paragraph with leading spaces.
    await realPaste(page, TEXT, "plain");
    await question(page).getByRole("button", { name: "Keep the formatting (Verse)" }).click();
    await page.keyboard.press("ControlOrMeta+Enter"); // leave the verse
    await page.keyboard.type("    placeholder prose with four leading spaces");
    await save(page);
    expect(texts(stored(slug))).toEqual([
      `verse:${TEXT}`,
      "paragraph:    placeholder prose with four leading spaces",
    ]);

    const checkProse = async (paragraph: Locator, where: string) => {
      const layout = await layoutOf(paragraph);
      expect(layout.text, where).toBe("    placeholder prose with four leading spaces");
      expect(layout.whiteSpace, `${where}: prose shown as stored`).toBe("break-spaces");
      const left = await paragraph.evaluate((element) => element.getBoundingClientRect().left);
      expect(layout.lines[0]!.x - left, `${where}: leading spaces visible`).toBeGreaterThan(8);
    };

    // Editor.
    const editorVerse = await layoutOf(editorContent(page).locator(".verse"));
    expectLiveCheckLayout(editorVerse, "editor");
    expect(editorVerse.whiteSpace).toBe("pre-wrap");
    expect(editorVerse.tabSize).toBe("4");
    await checkProse(editorContent(page).locator("p").last(), "editor");

    // Preview.
    await page.goto(`/admin/works/${id}/preview`);
    const preview = page.getByTestId("preview").getByTestId("literary-text");
    const previewVerse = await layoutOf(preview.locator(".doc-verse"));
    expectLiveCheckLayout(previewVerse, "preview");
    expect(previewVerse.whiteSpace).toBe("pre-wrap");
    expect(previewVerse.tabSize).toBe("4");
    await checkProse(preview.locator("p").last(), "preview");

    // Publish, then the public pages in both interface languages.
    await page.getByRole("button", { name: "Publish this version" }).click();
    await expect(page).toHaveURL(/\?published=1$/);
    for (const locale of ["ne", "en"]) {
      const { visitor, status, close } = await publicPage(page, `/${locale}/works/${slug}`);
      expect(status).toBe(200);
      const text = visitor.getByTestId("literary-text");
      await expect(text).toHaveAttribute("lang", "ne");
      const verse = await layoutOf(text.locator(".doc-verse"));
      expectLiveCheckLayout(verse, `/${locale}`);
      expect(verse.whiteSpace).toBe("pre-wrap");
      expect(verse.tabSize).toBe("4");
      await checkProse(text.locator("p").last(), `/${locale}`);
      await close();
    }
    // The published snapshot is the draft, byte for byte.
    expect(
      sql(
        `select (d.doc = w.published_doc)::text from public.works w join public.work_drafts d on d.work_id = w.id where w.slug = ${quote(slug)}`,
      ),
    ).toBe("true");
  });

  test("phone-sized screen with touch: the question fits and works", async ({ browser }) => {
    const context = await browser.newContext({
      storageState: STORAGE,
      permissions: CLIPBOARD,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    page.on("dialog", (dialog) => void dialog.accept());
    const slug = work("mobile");
    await createStory(page, slug);
    await editorContent(page).tap();
    await realPaste(page, TEXT, "plain");
    await expect(question(page)).toBeVisible();
    const box = (await question(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    for (const name of ["Keep the formatting (Verse)", "Paste as prose", "Cancel"]) {
      const target = (await question(page).getByRole("button", { name }).boundingBox())!;
      expect(target.height, name).toBeGreaterThanOrEqual(24);
      expect(target.width, name).toBeGreaterThanOrEqual(24);
    }
    await question(page).getByRole("button", { name: "Keep the formatting (Verse)" }).tap();
    await expect(question(page)).toHaveCount(0);
    await save(page);
    expect(texts(stored(slug))).toEqual([`verse:${TEXT}`]);
    await context.close();
  });
});
