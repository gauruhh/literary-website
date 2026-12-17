import { existsSync, mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";
import { PLACEHOLDER_VERSE_NE } from "../src/lib/content/doc/fixtures";
import { docToPlainText, parseLiteraryDoc } from "../src/lib/content/doc/model";
import { adminNav, env, pastePlainText, quote, signInWithCode, sql } from "./support";

/**
 * Phase 3 milestone 3 in a real browser against the local stack: autosave, offline and failed
 * saves, crash recovery from the encrypted local copy, two windows editing at once, revision
 * restore, and sign-out clearing local copies. Every check of what was stored reads Postgres
 * directly. Runs after admin-auth.spec.ts (TOTP enrolment). Placeholder text only.
 */

const slug = `e2e-autosave-${Date.now()}`;
const STORAGE = "test-results/e2e-auth-admin-session.json";
let workUrl = "";

test.describe.configure({ mode: "serial" });

/* ── Helpers ───────────────────────────────────────────────────────────────────────────── */

const status = (page: Page) => page.getByTestId("save-status");
const content = (page: Page) => page.locator(".literary-editor-content");

async function openWork(page: Page) {
  await page.goto(workUrl);
  await expect(page.locator("[data-ready] .literary-editor-content")).toBeVisible();
}

/** Places the caret at the end of the document and types. */
async function typeAtEnd(page: Page, text: string) {
  await content(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(text);
}

type StoredDraft = { title: string; text: string; version: number };

function storedDraft(): StoredDraft {
  const row = JSON.parse(
    sql(
      `select json_build_object('title', d.title, 'doc', d.doc, 'version', d.version)::text
       from public.work_drafts d join public.works w on w.id = d.work_id where w.slug = ${quote(slug)}`,
    ),
  ) as { title: string; doc: unknown; version: number };
  const doc = parseLiteraryDoc(row.doc);
  if (!doc.ok) throw new Error("Stored draft failed validation");
  return { title: row.title, text: docToPlainText(doc.doc), version: row.version };
}

function storedRevisions(): { reason: string; text: string }[] {
  const rows = JSON.parse(
    sql(
      `select coalesce(json_agg(json_build_object('reason', r.reason, 'doc', r.doc)
         order by r.created_at, r.id), '[]'::json)::text
       from public.work_revisions r join public.works w on w.id = r.work_id
       where w.slug = ${quote(slug)}`,
    ),
  ) as { reason: string; doc: unknown }[];
  return rows.map((row) => {
    const doc = parseLiteraryDoc(row.doc);
    return { reason: row.reason, text: doc.ok ? docToPlainText(doc.doc) : "<invalid>" };
  });
}

/** Reads the browser's recovery database without creating it. */
function readRecovery(page: Page) {
  return page.evaluate(async () => {
    const known = await indexedDB.databases();
    if (!known.some((db) => db.name === "literary-editor-recovery")) {
      return {
        count: 0,
        owner: null as string | null,
        records: [] as { keys: string[]; text: string }[],
      };
    }
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("literary-editor-recovery");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const all = (name: string) =>
      new Promise<Record<string, unknown>[]>((resolve, reject) => {
        if (!db.objectStoreNames.contains(name)) return resolve([]);
        const request = db.transaction(name).objectStore(name).getAll();
        request.onsuccess = () => resolve(request.result as Record<string, unknown>[]);
        request.onerror = () => reject(request.error);
      });
    const copies = await all("copies");
    const meta = await all("meta");
    db.close();
    return {
      count: copies.length,
      owner: (meta.find((entry) => entry.name === "owner")?.userId as string | undefined) ?? null,
      // Everything stored, decoded as text, to prove no readable writing is in it.
      records: copies.map((copy) => ({
        keys: Object.keys(copy).sort(),
        text: new TextDecoder("utf-8").decode(new Uint8Array(copy.data as ArrayBuffer)),
      })),
    };
  });
}

/* ── Setup: sign in once and create a work ─────────────────────────────────────────────── */

test("sign in and create a work for the autosave tests", async ({ page, context }) => {
  await signInWithCode(page);
  await adminNav(page, "Works").click();
  await page.getByRole("link", { name: "New work" }).click();
  await expect(page.locator("form[data-ready]:visible")).toBeVisible();
  await page.getByLabel("Language of the text").selectOption("ne");
  await page.getByLabel("Title").fill("नमुना स्वतः बचत (placeholder)");
  await page.getByLabel("Web address").fill(slug);
  await page.getByRole("button", { name: "Create and open the editor" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/[0-9a-f-]{36}$/);
  workUrl = new URL(page.url()).pathname;
  if (!existsSync("test-results")) mkdirSync("test-results");
  // Cookies only: the next tests reuse the session but start with empty browser storage.
  await context.storageState({ path: STORAGE });
});

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE });

  test("autosaves within 3 s of typing stopping, without pressing Save", async ({ page }) => {
    await openWork(page);
    const before = storedDraft().version;
    await typeAtEnd(page, "Placeholder autosave line.");
    await expect(status(page)).toHaveAttribute("data-state", "saved", { timeout: 3_000 });
    await expect(status(page)).toHaveText(/^Saved at /);
    const draft = storedDraft();
    expect(draft.text).toBe("Placeholder autosave line.");
    expect(draft.version).toBe(before + 1);
    expect(storedRevisions().map((revision) => revision.reason)).toContain("autosave");
    // A confirmed save leaves no local copy behind.
    await expect.poll(async () => (await readRecovery(page)).count).toBe(0);
  });

  test("an interrupted connection shows Offline, keeps an encrypted copy, and saves on reconnect", async ({
    page,
    context,
  }) => {
    await openWork(page);
    await context.setOffline(true);
    await typeAtEnd(page, " Placeholder offline words.");
    await expect(status(page)).toHaveAttribute("data-state", "offline", { timeout: 10_000 });
    await expect(status(page)).toContainText("Offline");
    expect(storedDraft().text).not.toContain("offline words");

    // The local copy exists and holds no readable text.
    await expect.poll(async () => (await readRecovery(page)).count).toBe(1);
    const local = await readRecovery(page);
    expect(local.records[0]!.keys).toEqual([
      "baseVersion",
      "data",
      "href", // the editor page's path, for the expiry notice (OI-43 R2): no text
      "iv",
      "ownerId",
      "workId",
      "writtenAt",
    ]);
    expect(local.records[0]!.text).not.toContain("Placeholder");
    expect(local.records[0]!.text).not.toContain("offline");

    await context.setOffline(false);
    await expect(status(page)).toHaveAttribute("data-state", "saved", { timeout: 15_000 });
    expect(storedDraft().text).toBe("Placeholder autosave line. Placeholder offline words.");
    await expect.poll(async () => (await readRecovery(page)).count).toBe(0);
  });

  test("a failed save says so, keeps the text, and succeeds on retry", async ({ page }) => {
    await openWork(page);
    // Server Actions post to the page's URL; fail them as a broken server would.
    await page.route(workUrl, (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 500, body: "Placeholder server failure" })
        : route.continue(),
    );
    await typeAtEnd(page, " Placeholder retry words.");
    await expect(status(page)).toHaveAttribute("data-state", "error", { timeout: 10_000 });
    await expect(status(page)).toHaveText(/^Save failed: /);
    expect(storedDraft().text).not.toContain("retry words");

    await page.unroute(workUrl);
    await page.getByRole("button", { name: "Retry now" }).click();
    await expect(status(page)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    expect(storedDraft().text).toContain("Placeholder retry words.");
  });

  test("unsaved writing survives a crashed tab and is restored from the local copy", async ({
    page,
    context,
  }) => {
    await openWork(page);
    // A crashed tab sends nothing. Save requests are refused for the whole browser context from
    // the moment it goes offline (OI-28, owner 2026-12-17): Playwright can lift the offline
    // emulation while the old document is still unloading, and a page-level block set only
    // just before leaving could miss a save sent in that moment (checkpoint 2 item 12; trace of
    // 17e3525). The block is lifted before the reopened tab below must save.
    const refuseSaves = (route: Route) =>
      route.request().method() === "POST" ? route.abort() : route.continue();
    await context.setOffline(true);
    await context.route(workUrl, refuseSaves);
    await typeAtEnd(page, " नमुना दुर्घटना पङ्क्ति (placeholder crash line)");
    await expect(status(page)).toHaveAttribute("data-state", "offline", { timeout: 10_000 });
    await expect.poll(async () => (await readRecovery(page)).count).toBe(1);
    // The editor's document is destroyed while still offline, so its scripts never run again
    // (as after a crash). Closing the page would not do: Playwright detaches the offline
    // emulation first, and the editor would see the connection return and save. Crashing the
    // renderer takes the whole test context (and its storage) down with it.
    page.on("dialog", (dialog) => void dialog.accept()); // "leave with unsaved changes?"
    await page.goto("about:blank");
    expect(storedDraft().text).not.toContain("दुर्घटना");
    await context.setOffline(false);

    const reopened = await context.newPage();
    await reopened.goto(workUrl);
    const banner = reopened.getByTestId("recovery");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Unsaved writing was found on this device");
    // Editing waits for the decision, so the found copy can't be overwritten.
    await expect(content(reopened)).toHaveAttribute("contenteditable", "false");

    await context.unroute(workUrl, refuseSaves);
    await reopened.getByRole("button", { name: "Restore unsaved writing" }).click();
    await expect(content(reopened)).toContainText("नमुना दुर्घटना पङ्क्ति");
    await expect(status(reopened)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    expect(storedDraft().text).toContain("नमुना दुर्घटना पङ्क्ति (placeholder crash line)");
    await expect.poll(async () => (await readRecovery(reopened)).count).toBe(0);
  });

  test("two windows: a conflict is detected and neither text is lost", async ({
    page,
    context,
  }) => {
    const first = page;
    const second = await context.newPage();
    await openWork(first);
    await openWork(second);

    await typeAtEnd(first, " Placeholder from window one.");
    await expect(status(first)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });

    await typeAtEnd(second, " Placeholder from window two.");
    await expect(status(second)).toHaveAttribute("data-state", "conflict", { timeout: 10_000 });
    await expect(second.getByTestId("conflict")).toContainText("changed somewhere else");
    // Nothing was overwritten.
    expect(storedDraft().text).toContain("window one");
    expect(storedDraft().text).not.toContain("window two");

    // Window two keeps its text; window one's saved text goes to the history.
    await second.getByRole("button", { name: "Keep the text in this window" }).click();
    await expect(status(second)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    expect(storedDraft().text).toContain("window two");
    expect(storedDraft().text).not.toContain("window one");
    const replaced = storedRevisions().filter((revision) => revision.reason === "replaced");
    expect(replaced.at(-1)!.text).toContain("Placeholder from window one.");

    // Window one now conflicts; it takes the saved version, and its own text is kept.
    await typeAtEnd(first, " Placeholder later edit in window one.");
    await expect(status(first)).toHaveAttribute("data-state", "conflict", { timeout: 10_000 });
    await first.getByRole("button", { name: "Use the saved version" }).click();
    await expect(status(first)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    await expect(content(first)).toContainText("window two");
    await expect(content(first)).not.toContainText("later edit");
    const copies = storedRevisions().filter((revision) => revision.reason === "unsaved_copy");
    expect(copies.at(-1)!.text).toContain("Placeholder later edit in window one.");
    expect(storedDraft().text).toContain("window two");
    await second.close();
  });

  test("history: preview and restore keep verse exactly, and the replaced draft is kept", async ({
    page,
  }) => {
    await openWork(page);
    page.on("dialog", (dialog) => void dialog.accept());

    // Replace the text with placeholder verse and save it as a version.
    await content(page).click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.press("Backspace");
    const verse = page.getByRole("button", { name: "Verse" });
    if ((await verse.getAttribute("aria-pressed")) !== "true") await verse.click();
    await pastePlainText(page, PLACEHOLDER_VERSE_NE);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(status(page)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    expect(storedDraft().text).toBe(PLACEHOLDER_VERSE_NE);

    // Overwrite it, then save again (focus is on the Save button: return to the text first).
    await content(page).click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Placeholder replacement text.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(status(page)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    expect(storedDraft().text).toBe("Placeholder replacement text.");

    // Newest first: the replacement, then the verse. Preview the verse.
    await page.getByRole("button", { name: "History" }).click();
    const history = page.getByTestId("history");
    const saved = history.getByRole("listitem").filter({ hasText: /· Saved ·/ });
    await expect(saved.nth(1)).toBeVisible({ timeout: 10_000 });
    await saved.nth(1).getByRole("button", { name: "Preview" }).click();
    const preview = page.getByTestId("revision-preview").locator("pre");
    await expect(preview).toBeVisible();
    expect(await preview.textContent()).toBe(PLACEHOLDER_VERSE_NE);
    await expect(preview).toHaveAttribute("lang", "ne");

    // Restore it: the editor and the database get the verse back byte for byte.
    await saved.nth(1).getByRole("button", { name: "Restore" }).click();
    await expect(page.getByTestId("revision-preview")).toHaveCount(0);
    expect(await page.locator(".literary-editor-content .verse").textContent()).toBe(
      PLACEHOLDER_VERSE_NE,
    );
    expect(storedDraft().text).toBe(PLACEHOLDER_VERSE_NE);
    const before = storedRevisions().filter((revision) => revision.reason === "before_restore");
    expect(before.at(-1)!.text).toBe("Placeholder replacement text.");
    await expect(history).toContainText("Before restoring an earlier version");

    // And it survives a reload unchanged.
    await openWork(page);
    expect(await page.locator(".literary-editor-content .verse").textContent()).toBe(
      PLACEHOLDER_VERSE_NE,
    );
  });

  /* ── OI-43: content integrity (docs/status/2026-12-13-oi-43-content-integrity.md) ──────── */

  /** Presses Undo many times (keyboard and toolbar), then waits for any save to finish. */
  async function undoRepeatedly(page: Page) {
    await content(page).click();
    for (let i = 0; i < 15; i += 1) await page.keyboard.press("ControlOrMeta+Z");
    const toolbarUndo = page.getByRole("button", { name: "Undo" });
    for (let i = 0; i < 5 && (await toolbarUndo.isEnabled()); i += 1) await toolbarUndo.click();
    // Give autosave time to run (1 s after the last change), then wait until it has settled.
    await page.waitForTimeout(2_000);
    await expect(status(page)).toHaveAttribute("data-state", /^(saved|idle)$/, {
      timeout: 10_000,
    });
  }

  test("OI-43: Undo cannot step back past a version restored from History", async ({ page }) => {
    await openWork(page);
    page.on("dialog", (dialog) => void dialog.accept());
    const save = page.getByRole("button", { name: "Save", exact: true });

    await content(page).click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Placeholder undo base.");
    await save.click();
    await expect(status(page)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    await content(page).click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Placeholder newer text.");
    await save.click();
    await expect(status(page)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });

    // Restore the earlier version, in the same editing session.
    await page.getByRole("button", { name: "History" }).click();
    const saved = page
      .getByTestId("history")
      .getByRole("listitem")
      .filter({ hasText: /· Saved ·/ });
    await expect(saved.nth(1)).toBeVisible({ timeout: 10_000 });
    await saved.nth(1).getByRole("button", { name: "Restore" }).click();
    await expect(content(page)).toHaveText("Placeholder undo base.");
    const restoredVersion = storedDraft().version;

    // Typing after the restore can be undone, but Undo must stop at the restored text.
    await typeAtEnd(page, " Placeholder typed after restoring.");
    await expect(status(page)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    await undoRepeatedly(page);
    await expect(content(page)).toHaveText("Placeholder undo base.");
    const draft = storedDraft();
    expect(draft.text).toBe("Placeholder undo base.");
    expect(draft.text).not.toContain("newer");
    expect(draft.version).toBeGreaterThan(restoredVersion);
  });

  test("OI-43: after 'Use the saved version', Undo cannot bring back the discarded text", async ({
    page,
    context,
  }) => {
    const first = page;
    const second = await context.newPage();
    await openWork(first);
    await openWork(second);

    await typeAtEnd(first, " Placeholder kept by window one.");
    await expect(status(first)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    await typeAtEnd(second, " Placeholder discarded by window two.");
    await expect(status(second)).toHaveAttribute("data-state", "conflict", { timeout: 10_000 });
    await second.getByRole("button", { name: "Use the saved version" }).click();
    await expect(status(second)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    await expect(content(second)).toContainText("kept by window one");
    await expect(content(second)).not.toContainText("discarded");

    await undoRepeatedly(second);
    await expect(content(second)).toContainText("kept by window one");
    await expect(content(second)).not.toContainText("discarded");
    expect(storedDraft().text).toContain("kept by window one");
    expect(storedDraft().text).not.toContain("discarded");
    // The discarded text itself stays in the history, as before.
    const copies = storedRevisions().filter((revision) => revision.reason === "unsaved_copy");
    expect(copies.at(-1)!.text).toContain("Placeholder discarded by window two.");
    await second.close();
  });

  test("OI-43: leaving through a link right after typing still saves the text", async ({
    page,
  }) => {
    await openWork(page);
    await typeAtEnd(page, " Placeholder typed just before leaving.");
    // At once, before the 1 s autosave: an in-app link (client-side navigation, no unload).
    await adminNav(page, "Works").click();
    await expect(page).toHaveURL(/\/admin\/works$/);
    await expect
      .poll(() => storedDraft().text, { timeout: 10_000 })
      .toContain("Placeholder typed just before leaving.");
    // Back in the editor: the saved text, and no stale recovery offer.
    await openWork(page);
    await expect(content(page)).toContainText("Placeholder typed just before leaving.");
    await expect(page.getByText(/unsaved writing/i)).toHaveCount(0);
  });

  test("OI-43: writing after the session has ended is kept and recovered after signing in", async ({
    page,
    context,
  }) => {
    await openWork(page);
    page.on("dialog", (dialog) => void dialog.accept()); // "leave with unsaved changes?"
    // The session ends while the editor is open (cookies gone, as after expiry).
    await context.clearCookies();
    await typeAtEnd(page, " Placeholder typed after the session ended.");
    await expect.poll(async () => (await readRecovery(page)).count).toBe(1);
    await page.waitForTimeout(3_000); // autosave tried and was refused
    expect(storedDraft().text).not.toContain("after the session ended");
    await expect(status(page)).not.toHaveAttribute("data-state", "saved");

    await signInWithCode(page);
    // Not openWork(): with a copy found, editing waits for the author's choice.
    await page.goto(workUrl);
    const banner = page.getByTestId("recovery");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Unsaved writing was found on this device");
    await expect(content(page)).toHaveAttribute("contenteditable", "false");
    await page.getByRole("button", { name: "Restore unsaved writing" }).click();
    await expect(status(page)).toHaveAttribute("data-state", "saved", { timeout: 10_000 });
    expect(storedDraft().text).toContain("Placeholder typed after the session ended.");
    await expect.poll(async () => (await readRecovery(page)).count).toBe(0);
  });

  test("local copies belonging to another account are deleted", async ({ page }) => {
    await openWork(page);
    // Pretend another account left a copy in this browser.
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("literary-editor-recovery");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["copies", "meta"], "readwrite");
        tx.objectStore("meta").put({
          name: "owner",
          userId: "00000000-0000-4000-8000-000000000001",
        });
        tx.objectStore("copies").put({
          workId: "00000000-0000-4000-8000-000000000002",
          ownerId: "00000000-0000-4000-8000-000000000001",
          baseVersion: 1,
          writtenAt: Date.now(),
          iv: new Uint8Array(12),
          data: new ArrayBuffer(16),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    });
    expect((await readRecovery(page)).count).toBe(1);

    await adminNav(page, "Works").click();
    await expect(page).toHaveURL(/\/admin\/works$/);
    await expect.poll(async () => (await readRecovery(page)).count).toBe(0);
    expect((await readRecovery(page)).owner).not.toBe("00000000-0000-4000-8000-000000000001");
  });

  test("signing out warns about unsaved writing, then deletes local copies and the key", async ({
    page,
  }) => {
    await openWork(page);
    // Fail only the saves (their payload names the expected version); sign-out goes through.
    await page.route(workUrl, (route) =>
      route.request().method() === "POST" &&
      (route.request().postData() ?? "").includes("expectedVersion")
        ? route.fulfill({ status: 500, body: "Placeholder server failure" })
        : route.continue(),
    );
    await typeAtEnd(page, " Placeholder unsaved at sign-out.");
    await expect(status(page)).toHaveAttribute("data-state", "error", { timeout: 10_000 });
    await expect.poll(async () => (await readRecovery(page)).count).toBe(1);

    // Declining keeps everything. The warning appears only after an asynchronous check, so
    // wait for this dialog itself: otherwise the next step's handler can receive it too.
    const warning = page.waitForEvent("dialog");
    await page.getByRole("button", { name: "Sign out" }).click();
    const declined = await warning;
    expect(declined.message()).toContain("kept only on this device");
    await declined.dismiss();
    await expect(page).toHaveURL(workUrl);
    expect((await readRecovery(page)).count).toBe(1);

    // Accepting deletes the copies, the owner record and the server-side key.
    const again = page.waitForEvent("dialog");
    await page.getByRole("button", { name: "Sign out" }).click();
    const accepted = await again;
    expect(accepted.message()).toContain("kept only on this device");
    await accepted.accept();
    await expect(page).toHaveURL(/\/admin\/login$/);
    const local = await readRecovery(page);
    expect(local.count).toBe(0);
    expect(local.owner).toBeNull();
    expect(
      sql(
        `select count(*) from public.editor_recovery_keys k join auth.users u on u.id = k.user_id where u.email = ${quote(env("E2E_ADMIN_EMAIL"))}`,
      ),
    ).toBe("0");
  });
});

/* ── OI-43 R1–R3 (owner decisions 2026-12-13). Each signs in afresh: the test above signed out. */

test.describe("local recovery after the owner's decisions (OI-43 R1–R3)", () => {
  const failSaves = (page: Page) =>
    page.route(workUrl, (route) =>
      route.request().method() === "POST" &&
      (route.request().postData() ?? "").includes("expectedVersion")
        ? route.fulfill({ status: 500, body: "Placeholder server failure" })
        : route.continue(),
    );

  test("R2: copies are deleted after 30 days, with a warning and a link before", async ({
    page,
  }) => {
    await signInWithCode(page);
    await expect.poll(async () => (await readRecovery(page)).owner).not.toBeNull();
    const path = new URL(workUrl, page.url()).pathname;
    // Two fabricated copies (no text: random bytes), written 31 and 25 days ago.
    await page.evaluate(async (editorPath) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("literary-editor-recovery");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const day = 24 * 60 * 60 * 1000;
      const tx = db.transaction("copies", "readwrite");
      const base = { ownerId: "placeholder", baseVersion: 1, iv: new Uint8Array(12) };
      tx.objectStore("copies").put({
        ...base,
        workId: "00000000-0000-4000-8000-0000000000a1",
        writtenAt: Date.now() - 31 * day,
        data: crypto.getRandomValues(new Uint8Array(32)).buffer,
      });
      tx.objectStore("copies").put({
        ...base,
        workId: "00000000-0000-4000-8000-0000000000a2",
        writtenAt: Date.now() - 25 * day,
        href: editorPath,
        data: crypto.getRandomValues(new Uint8Array(32)).buffer,
      });
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    }, path);

    await page.reload();
    const notice = page.getByTestId("recovery-retention");
    await expect(notice).toContainText(
      "for more than 30 days without being saved, and has been deleted",
    );
    await expect(notice).toContainText("will be deleted soon");
    await expect(notice.getByRole("link")).toHaveAttribute("href", path);
    const local = await readRecovery(page);
    expect(local.count).toBe(1); // only the expired copy was deleted

    // Not expiring yet: no notice. (Clean up the fabricated copy first.)
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("literary-editor-recovery");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const tx = db.transaction("copies", "readwrite");
      tx.objectStore("copies").clear();
      await new Promise((resolve) => (tx.oncomplete = resolve));
      db.close();
    });
    await page.reload();
    await expect(page.getByRole("navigation", { name: "Admin" })).toBeVisible();
    await expect(page.getByTestId("recovery-retention")).toHaveCount(0);
  });

  test("R1: a copy that can no longer be opened is reported, never discarded silently", async ({
    page,
  }) => {
    await signInWithCode(page);
    await openWork(page);
    await failSaves(page);
    await typeAtEnd(page, " Placeholder kept before signing out elsewhere.");
    await expect(status(page)).toHaveAttribute("data-state", "error", { timeout: 10_000 });
    await expect.poll(async () => (await readRecovery(page)).count).toBe(1);

    // Signing out on another device deletes the key that protects this copy.
    sql(
      `delete from public.editor_recovery_keys where user_id = (select id from auth.users where email = ${quote(env("E2E_ADMIN_EMAIL"))})`,
    );
    page.on("dialog", (dialog) => void dialog.accept()); // "leave with unsaved changes?"
    await page.goto(workUrl);
    await expect(page.locator("[data-ready] .literary-editor-content")).toBeVisible();
    await expect(page.getByTestId("recovery-lost")).toContainText("could not be opened");
    await expect(page.getByTestId("recovery")).toHaveCount(0);
    expect((await readRecovery(page)).count).toBe(0);
    expect(storedDraft().text).not.toContain("Placeholder kept before signing out elsewhere.");
  });

  test("R3: text typed just before signing out is saved first, and the warning names other devices", async ({
    page,
  }) => {
    await signInWithCode(page);
    await openWork(page);
    const messages: string[] = [];
    page.on("dialog", (dialog) => {
      messages.push(dialog.message());
      void dialog.accept();
    });
    await typeAtEnd(page, " Placeholder typed just before signing out.");
    await page.getByRole("button", { name: "Sign out" }).click(); // within the autosave delay
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect(storedDraft().text).toContain("Placeholder typed just before signing out.");
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("unsaved writing kept on your other devices unrecoverable");
    expect(messages[0]).not.toContain("kept only on this device"); // saved, so nothing kept
    expect((await readRecovery(page)).count).toBe(0);
  });
});
