import { existsSync, mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { quote, signInWithCode, sql } from "./support";

/**
 * Ordering lists (M4 live check step 4, action 6 finding, 2026-12-03): chapters of a work and
 * works of a collection use the same component, and each is tested here on its own.
 *
 * - Layout: 44 × 44 px arrows in the same place on every row, before and after a move, at a
 *   desktop and a mobile width; long Nepali and English titles wrap without moving, stretching
 *   or overlapping the controls; the message never shifts the list.
 * - Keyboard: focus follows the moved item, switches arrow at the ends; unavailable moves are
 *   marked and send nothing; one message only.
 * - One request at a time, even with rapid key presses; failures (network, or the item gone)
 *   are announced, focus stays predictable and the shown order is the saved order.
 * - Trash keeps its confirmation; Remove works as before; content and statuses never change.
 *
 * Everything is created here in the CI database. All text is labelled placeholder (rule 1).
 */

const STORAGE = "test-results/reorder-admin.json";
const run = Date.now();
const DOC = JSON.stringify({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "placeholder text" }] }],
});
const FAILED = "The change could not be made. Nothing was changed; try again.";
const TRASH_CONFIRM =
  "Move this chapter to Trash? It is unpublished at once and can be restored from Trash.";

// Long titles: Nepali with spaces, English with one long unbroken token.
const LONG_NE = Array(3)
  .fill("नमुना अध्याय — लामो नेपाली शीर्षक, पङ्क्ति बेरिने परीक्षण (placeholder)")
  .join(" ");
const LONG_EN = `Placeholder item with a deliberately long English title to test wrapping ${"placeholder-unbroken-".repeat(6)}end`;
const SHORT = "नमुना ३ (placeholder)";
const TITLES = [LONG_NE, LONG_EN, SHORT];

const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
] as const;

test.describe.configure({ mode: "serial" });

/* ── Seeding (CI database only) ───────────────────────────────────────────────────────── */

function seedWork(slug: string, title: string, kind: "story" | "poem"): string {
  return sql(
    `with w as (insert into public.works (kind, slug, lang) values ('${kind}', ${quote(slug)}, 'ne') returning id),
          d as (insert into public.work_drafts (work_id, title, doc) select id, ${quote(title)}, ${quote(DOC)}::jsonb from w)
     select id from w`,
  );
}

function seedChapter(workId: string, position: number, title: string, published: boolean) {
  const slug = `reorder-chapter-${position}`;
  const columns = published ? ", status, title, published_doc, published_at" : "";
  const values = published ? `, 'published', ${quote(title)}, ${quote(DOC)}::jsonb, now()` : "";
  return sql(
    `with s as (insert into public.work_sections (work_id, position, slug${columns})
                values (${quote(workId)}, ${position}, ${quote(slug)}${values}) returning id),
          d as (insert into public.work_section_drafts (section_id, title, doc) select id, ${quote(title)}, ${quote(DOC)}::jsonb from s)
     select id from s`,
  );
}

/* ── The two lists under test ─────────────────────────────────────────────────────────── */

type Target = {
  name: string;
  path: () => string;
  panel: string;
  list: string;
  row: string;
  actionLabel: string;
  ids: string[];
  dbOrder: () => string;
  snapshot: () => string;
  /** Makes item `id` disappear behind the page's back; returns a function that restores it. */
  vanish: (id: string) => () => void;
  vanishedError: string;
  /** Other parts of the page that load on their own and change its height (OI-32). */
  ready?: string;
};

const chapters: Target & { workId: string } = {
  name: "chapters of a work",
  workId: "",
  path: () => `/admin/works/${chapters.workId}`,
  panel: "chapters-panel",
  list: "chapter-list",
  row: "chapter-row",
  actionLabel: "Trash",
  ids: [],
  dbOrder: () =>
    sql(
      `select string_agg(id::text, ',' order by position) from public.work_sections
       where work_id = ${quote(chapters.workId)} and deleted_at is null`,
    ),
  snapshot: () =>
    sql(
      `select string_agg(concat_ws(':', s.id, s.status, s.deleted_at is null, md5(coalesce(s.published_doc::text, '')),
                                   coalesce(s.title, ''), md5(d.doc::text), d.title, d.version), '|' order by s.id)
              || '|' || (select concat_ws(':', w.status, d2.version, md5(d2.doc::text)) from public.works w
                         join public.work_drafts d2 on d2.work_id = w.id where w.id = ${quote(chapters.workId)})
       from public.work_sections s join public.work_section_drafts d on d.section_id = s.id
       where s.work_id = ${quote(chapters.workId)}`,
    ),
  vanish: (id) => {
    sql(`update public.work_sections set deleted_at = now() where id = ${quote(id)}`);
    return () => sql(`update public.work_sections set deleted_at = null where id = ${quote(id)}`);
  },
  vanishedError: "This chapter no longer exists or is in Trash.",
  // The work's editor sits above the chapter list and mounts after it (OI-32).
  ready: "[data-ready] .literary-editor-content",
};

const collection: Target & { collectionId: string } = {
  name: "works of a collection",
  collectionId: "",
  path: () => `/admin/collections/${collection.collectionId}`,
  panel: "entries-panel",
  list: "entries",
  row: "entry",
  actionLabel: "Remove",
  ids: [],
  dbOrder: () =>
    sql(
      `select string_agg(work_id::text, ',' order by position) from public.collection_items
       where collection_id = ${quote(collection.collectionId)}`,
    ),
  snapshot: () =>
    sql(
      `select string_agg(concat_ws(':', w.id, w.status, w.deleted_at is null, d.version, md5(d.doc::text), d.title), '|' order by w.id)
              || '|' || (select concat_ws(':', c.status, c.title) from public.collections c where c.id = ${quote(collection.collectionId)})
       from public.works w join public.work_drafts d on d.work_id = w.id
       where w.id in (select work_id from public.collection_items where collection_id = ${quote(collection.collectionId)})`,
    ),
  vanish: (id) => {
    const position = sql(
      `with d as (delete from public.collection_items where collection_id = ${quote(collection.collectionId)}
       and work_id = ${quote(id)} returning position) select position from d`,
    );
    return () =>
      sql(
        `insert into public.collection_items (collection_id, work_id, position)
         values (${quote(collection.collectionId)}, ${quote(id)}, ${position})`,
      );
  },
  vanishedError: "That entry no longer exists.",
};

/* ── Page helpers ─────────────────────────────────────────────────────────────────────── */

const arrow = (page: Page, id: string, control: "up" | "down" | "action") =>
  page.locator(`[data-item="${id}"][data-control="${control}"]`);

async function open(page: Page, t: Target) {
  await page.goto(t.path());
  await expect(page.locator(`[data-testid="${t.list}"][data-ready]`)).toBeVisible();
  // Wait for anything above the list that loads separately, so layout is measured once it is
  // final (OI-32: the first measurement was taken before the editor had mounted).
  if (t.ready) await expect(page.locator(t.ready)).toBeVisible();
}

const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return "";
    if (el.dataset.testid === "reorder-message") return "message";
    return `${el.dataset.item ?? ""}:${el.dataset.control ?? ""}`;
  });

const displayedOrder = (page: Page, t: Target) =>
  page
    .locator(`[data-testid="${t.row}"] [data-control="up"]`)
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-item")).join(","));

/** Waits until the request has finished and both the saved and the shown order are `ids`. */
async function settled(page: Page, t: Target, ids: string[]) {
  await expect.poll(() => t.dbOrder()).toBe(ids.join(","));
  await expect.poll(() => displayedOrder(page, t)).toBe(ids.join(","));
  await expect(page.getByTestId(t.list)).not.toHaveAttribute("aria-busy", "true");
}

/** Top of an element in page coordinates (independent of scrolling, which focus may cause). */
const pageTop = (locator: Locator) =>
  locator.evaluate((element) => element.getBoundingClientRect().top + window.scrollY);

/** Counts the Server Action requests (POST with a Next-Action header) the page sends. */
function countActions(page: Page) {
  const counter = { value: 0 };
  page.on("request", (request) => {
    if (request.method() === "POST" && request.headers()["next-action"]) counter.value += 1;
  });
  return counter;
}

type Box = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
};
type RowLayout = {
  text: string;
  row: Box;
  title: Box;
  up: Box;
  down: Box;
  action: Box;
  overflow: boolean;
};

function layout(page: Page, t: Target): Promise<RowLayout[]> {
  return page.locator(`[data-testid="${t.row}"]`).evaluateAll((rows) =>
    rows.map((row) => {
      const box = (el: Element | null) => {
        const r = el!.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      };
      return {
        text: row.querySelector("[data-testid=reorder-title]")!.textContent ?? "",
        row: box(row),
        title: box(row.querySelector("[data-testid=reorder-title]")),
        up: box(row.querySelector("[data-control=up]")),
        down: box(row.querySelector("[data-control=down]")),
        action: box(row.querySelector("[data-control=action]")),
        overflow: row.scrollWidth > row.clientWidth + 1,
      };
    }),
  );
}

/** Same layout rules on every row; returns the control positions to compare across moves. */
function checkLayout(rows: RowLayout[], mobile: boolean) {
  expect(rows.length).toBe(3);
  for (const row of rows) {
    for (const control of [row.up, row.down]) {
      expect(control.width).toBeCloseTo(44, 0);
      expect(control.height).toBeCloseTo(44, 0);
    }
    expect(row.action.height).toBeCloseTo(44, 0);
    expect(row.overflow).toBe(false);
    expect(row.action.right).toBeLessThanOrEqual(row.row.right + 0.5);
    if (mobile) {
      // Beneath the title, never beside or over it.
      expect(row.up.top).toBeGreaterThanOrEqual(row.title.bottom - 0.5);
    } else {
      // Beside the title, which wraps in its own column.
      expect(row.title.right).toBeLessThanOrEqual(row.up.left + 0.5);
    }
  }
  // Identical controls in identical places on every row.
  for (const key of ["up", "down", "action"] as const) {
    const lefts = rows.map((row) => row[key].left);
    const widths = rows.map((row) => row[key].width);
    for (const value of lefts) expect(value).toBeCloseTo(lefts[0]!, 0);
    for (const value of widths) expect(value).toBeCloseTo(widths[0]!, 0);
  }
  if (!mobile) {
    const offsets = rows.map((row) => row.up.top - row.row.top);
    for (const value of offsets) expect(value).toBeCloseTo(offsets[0]!, 0);
  }
  // The two long titles, wherever they are now, really wrap (several lines): not cut off.
  for (const long of [LONG_NE, LONG_EN]) {
    const row = rows.find((candidate) => candidate.text.includes(long));
    expect(row, long).toBeDefined();
    expect(row!.title.height).toBeGreaterThan(40);
  }
  return rows.map((row) => ({ up: row.up.left, down: row.down.left, action: row.action.left }));
}

/* ── Setup ─────────────────────────────────────────────────────────────────────────────── */

test("sign in once and create placeholder chapters and a collection", async ({ page, context }) => {
  await signInWithCode(page);
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });

  chapters.workId = seedWork(`e2e-reorder-story-${run}`, "नमुना क्रम कथा (placeholder)", "story");
  chapters.ids = TITLES.map((title, i) => seedChapter(chapters.workId, i + 1, title, i === 0));

  // A CTE, so psql prints only the id (a bare INSERT … RETURNING also prints "INSERT 0 1").
  collection.collectionId = sql(
    `with c as (insert into public.collections (kind, slug, lang, title, status, published_at)
     values ('series', ${quote(`e2e-reorder-series-${run}`)}, 'ne', 'नमुना क्रम शृङ्खला (placeholder)', 'published', now())
     returning id) select id from c`,
  );
  collection.ids = TITLES.map((title, i) =>
    seedWork(`e2e-reorder-poem-${i}-${run}`, title, "poem"),
  );
  sql(
    `insert into public.collection_items (collection_id, work_id, position) values ${collection.ids
      .map((id, i) => `(${quote(collection.collectionId)}, ${quote(id)}, ${i + 1})`)
      .join(", ")}`,
  );
});

/* ── The same behaviour, tested separately for each list ─────────────────────────────── */

for (const t of [chapters, collection]) {
  test.describe(t.name, () => {
    test.use({ storageState: STORAGE });
    let before = "";

    test.beforeAll(() => {
      before = t.snapshot();
    });

    for (const viewport of VIEWPORTS) {
      test(`layout is stable with long titles (${viewport.name})`, async ({ page }) => {
        const [a, b, c] = t.ids as [string, string, string];
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await open(page, t);
        const mobile = viewport.name === "mobile";
        const positions = checkLayout(await layout(page, t), mobile);
        const listTop = await pageTop(page.getByTestId(t.list));

        // Move by keyboard, then check nothing moved but the rows themselves.
        await arrow(page, c, "up").focus();
        await page.keyboard.press("Enter");
        await settled(page, t, [a, c, b]);
        await expect(page.getByTestId("reorder-message")).toContainText("moved to position 2");
        expect(checkLayout(await layout(page, t), mobile)).toEqual(positions);
        expect(await pageTop(page.getByTestId(t.list))).toBeCloseTo(listTop, 0);

        // Focus stayed on c's ↑: up again (c is first, focus moves to its ↓), then down twice.
        await page.keyboard.press("Enter");
        await settled(page, t, [c, a, b]);
        expect(checkLayout(await layout(page, t), mobile)).toEqual(positions);
        await page.keyboard.press("Enter");
        await settled(page, t, [a, c, b]);
        await page.keyboard.press("Enter");
        await settled(page, t, [a, b, c]);
        expect(checkLayout(await layout(page, t), mobile)).toEqual(positions);

        const axe = await new AxeBuilder({ page }).include(`[data-testid="${t.panel}"]`).analyze();
        expect(axe.violations).toEqual([]);
      });
    }

    test("keyboard: focus follows the item, ends are unavailable, one message", async ({
      page,
    }) => {
      const [a, b, c] = t.ids as [string, string, string];
      const actions = countActions(page);
      await open(page, t);
      const message = page.getByTestId("reorder-message");

      await arrow(page, c, "up").focus();
      await page.keyboard.press("Enter");
      await settled(page, t, [a, c, b]);
      await expect.poll(() => focused(page)).toBe(`${c}:up`);
      await expect(message.getByRole("status")).toHaveText(`“${SHORT}” moved to position 2 of 3.`);

      await page.keyboard.press("Enter");
      await settled(page, t, [c, a, b]);
      // c is first: its ↑ is unavailable, so focus moves to its ↓.
      await expect.poll(() => focused(page)).toBe(`${c}:down`);
      await expect(arrow(page, c, "up")).toHaveAttribute("aria-disabled", "true");
      await expect(message.getByRole("status")).toHaveText(`“${SHORT}” moved to position 1 of 3.`);

      await page.keyboard.press("Enter");
      await settled(page, t, [a, c, b]);
      await expect.poll(() => focused(page)).toBe(`${c}:down`);

      await page.keyboard.press("Enter");
      await settled(page, t, [a, b, c]);
      // c is last: its ↓ is unavailable, so focus moves to its ↑.
      await expect.poll(() => focused(page)).toBe(`${c}:up`);
      await expect(arrow(page, c, "down")).toHaveAttribute("aria-disabled", "true");
      expect(actions.value).toBe(4);

      // Unavailable moves send nothing and change nothing.
      await arrow(page, a, "up").focus();
      await page.keyboard.press("Enter");
      await expect(message.getByRole("status")).toHaveText(`“${LONG_NE}” is already first.`);
      await arrow(page, c, "down").focus();
      await page.keyboard.press("Enter");
      await expect(message.getByRole("status")).toHaveText(`“${SHORT}” is already last.`);
      expect(actions.value).toBe(4);
      await settled(page, t, [a, b, c]);
      await expect(arrow(page, a, "up")).toHaveAttribute("aria-disabled", "true");
      for (const id of [a, b])
        await expect(arrow(page, id, "down")).not.toHaveAttribute("aria-disabled");
      for (const id of [b, c])
        await expect(arrow(page, id, "up")).not.toHaveAttribute("aria-disabled");

      // One message only: none beside the buttons, no stale or duplicate feedback.
      const panel = page.getByTestId(t.panel);
      await expect(panel.getByText(/moved to position|is already (first|last)/)).toHaveCount(1);
      await expect(message.getByRole("alert")).toHaveText("");
      for (const controls of await panel.getByTestId("reorder-controls").all()) {
        expect((await controls.innerText()).replace(/\s+/g, "")).toBe(`↑↓${t.actionLabel}`);
      }
      // The accessible names are unchanged.
      await expect(page.getByRole("button", { name: `Move “${SHORT}” up` })).toHaveCount(1);
      await expect(page.getByRole("button", { name: `Move “${SHORT}” down` })).toHaveCount(1);
    });

    test("one request at a time, even with rapid key presses", async ({ page }) => {
      const [a, b, c] = t.ids as [string, string, string];
      const actions = countActions(page);
      await open(page, t);
      await page.route("**/admin/**", async (route) => {
        if (route.request().method() === "POST" && route.request().headers()["next-action"]) {
          await new Promise((resolve) => setTimeout(resolve, 1_500));
        }
        await route.continue();
      });

      await arrow(page, b, "down").focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await expect(page.getByTestId(t.list)).toHaveAttribute("aria-busy", "true");
      // Another row while the first request runs: ignored too.
      await arrow(page, a, "down").press("Enter");
      await arrow(page, b, "action").press("Enter");
      await settled(page, t, [a, c, b]);
      expect(actions.value).toBe(1);
      // b moved once, to the end: focus returns to b, on its ↑.
      await expect.poll(() => focused(page)).toBe(`${b}:up`);

      await page.unrouteAll({ behavior: "wait" });
      await page.keyboard.press("Enter");
      await settled(page, t, [a, b, c]);
      expect(actions.value).toBe(2);
    });

    test("a failed request is announced and the shown order stays the saved order", async ({
      page,
    }) => {
      const [a, b, c] = t.ids as [string, string, string];
      await open(page, t);
      const message = page.getByTestId("reorder-message");

      // 1. The request never reaches the server.
      await page.route("**/admin/**", (route) =>
        route.request().method() === "POST" && route.request().headers()["next-action"]
          ? route.abort("failed")
          : route.continue(),
      );
      await arrow(page, a, "down").focus();
      await page.keyboard.press("Enter");
      await expect(message.getByRole("alert")).toHaveText(FAILED);
      await settled(page, t, [a, b, c]);
      await expect.poll(() => focused(page)).toBe(`${a}:down`);
      await page.unrouteAll({ behavior: "wait" });

      // 2. The item disappeared after the page was loaded (another window, Trash…).
      const restore = t.vanish(b);
      try {
        await arrow(page, b, "down").focus();
        await page.keyboard.press("Enter");
        await expect(message.getByRole("alert")).toHaveText(t.vanishedError);
        // The page now shows the saved order, without the vanished item.
        await settled(page, t, [a, c]);
        // Its controls are gone, so focus moves to the message.
        await expect.poll(() => focused(page)).toBe("message");
      } finally {
        restore();
      }
      await open(page, t);
      await settled(page, t, [a, b, c]);
    });

    test("content, statuses and permissions are unchanged by reordering", async ({ page }) => {
      expect(t.snapshot()).toBe(before);
      // Signed out, the admin page is not available at all.
      await page.context().clearCookies();
      await page.goto(t.path());
      await expect(page).toHaveURL(/\/admin\/login/);
    });
  });
}

/* ── The actions beside the arrows ────────────────────────────────────────────────────── */

test.describe("row actions", () => {
  test.use({ storageState: STORAGE });

  test("Trash still asks first: Cancel changes nothing, OK moves the chapter to Trash", async ({
    page,
  }) => {
    const [a, b, c] = chapters.ids as [string, string, string];
    await open(page, chapters);

    let asked = "";
    page.once("dialog", (dialog) => {
      asked = dialog.message();
      void dialog.dismiss();
    });
    await arrow(page, a, "action").focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => asked).toBe(TRASH_CONFIRM);
    expect(sql(`select deleted_at is null from public.work_sections where id = ${quote(a)}`)).toBe(
      "t",
    );
    await settled(page, chapters, [a, b, c]);

    page.once("dialog", (dialog) => void dialog.accept());
    await arrow(page, c, "action").press("Enter");
    await expect(page).toHaveURL(/chapterTrashed=1$/);
    expect(
      sql(`select deleted_at is not null from public.work_sections where id = ${quote(c)}`),
    ).toBe("t");
    await expect(page.getByTestId("chapter-row")).toHaveCount(2);
  });

  test("Remove takes a work out of the collection without asking, as before", async ({ page }) => {
    const [a, b, c] = collection.ids as [string, string, string];
    page.on("dialog", () => {
      throw new Error("Remove must not ask for confirmation");
    });
    await open(page, collection);
    await arrow(page, b, "action").focus();
    await page.keyboard.press("Enter");
    await settled(page, collection, [a, c]);
    await expect(page.getByTestId("reorder-message").getByRole("status")).toHaveText(
      "Removed from the collection (the work itself is unchanged).",
    );
    // Focus moves to the same control on the next row.
    await expect.poll(() => focused(page)).toBe(`${c}:action`);
    // The work itself is unchanged.
    expect(sql(`select deleted_at is null from public.works where id = ${quote(b)}`)).toBe("t");
  });
});
