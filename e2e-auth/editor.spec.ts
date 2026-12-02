import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { PLACEHOLDER_VERSE_NE } from "../src/lib/content/doc/fixtures";
import { msUntilNextStep, totp } from "../tests/support/totp";
import { env, loadSharedState, quote, saveSharedState, sql } from "./support";

/**
 * Phase 3 milestone 2 in a real browser against the local stack: create a work, write in the
 * literary editor, save, and read the stored draft back from Postgres byte for byte
 * (CLAUDE.md rule 2). Runs after admin-auth.spec.ts, which enrols the administrator's TOTP.
 * All text is labelled placeholder (rule 1).
 */

const admin = { email: env("E2E_ADMIN_EMAIL"), password: env("E2E_ADMIN_PASSWORD") };
const slug = `e2e-placeholder-${Date.now()}`;
const title = "नमुना कविता (placeholder)";
// Typed into a prose paragraph: nothing here may be turned into smart quotes or dashes.
const TYPED_PROSE = `Placeholder "straight" 'quotes' -- dashes ... (c) 1/2`;
const TYPED_VERSE_TAIL = "\n\n    placeholder typed line";

test.describe.configure({ mode: "serial" });

async function signInWithCode(page: Page) {
  const state = loadSharedState();
  let now = Date.now();
  if (Math.floor(now / 30_000) <= state.lastStep) {
    await page.waitForTimeout(msUntilNextStep(now) + 1_000);
    now = Date.now();
  }
  saveSharedState({ ...state, lastStep: Math.floor(now / 30_000) });

  await page.goto("/admin/login");
  await expect(page.locator("form[data-ready]")).toBeVisible();
  await page.getByLabel("Email address").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/mfa$/);
  await page.getByLabel("6-digit code").fill(totp(state.totpSecret, now));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

const adminNav = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name, exact: true });

/** Pastes plain text the way a browser does (a ClipboardEvent with text/plain). */
async function pastePlainText(page: Page, text: string) {
  await page.locator(".literary-editor-content").evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    element.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, text);
}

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

  await expect(page.getByTestId("save-status")).toHaveText("Unsaved changes");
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
  await expect(page.getByTestId("save-status")).toHaveText("No changes yet");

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
    "Remove spaces at the start or end of the title.",
  );
  expect(storedDraft().title).toBe(title);
});
