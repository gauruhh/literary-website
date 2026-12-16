import { existsSync, mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { quote, signInWithCode, sql } from "./support";

/**
 * The author's home favourites (Phase 7 P7-4, D3, migration 17), in the CI database only.
 *
 * - With none chosen, the home page has no favourites section (no automatic substitution).
 * - The aal2 administrator adds, reorders and removes favourites on the dashboard; at most
 *   three; each change is saved through public.set_featured_works and audited.
 * - The home page shows them at once, in the chosen order (the catalogue tag is expired).
 * - A work moved to Trash leaves the selection by itself.
 * - The panel passes axe. The test leaves no favourite behind.
 *
 * All works are created here; all text is labelled placeholder (rule 1).
 */

const STORAGE = "test-results/favourites-admin.json";
const run = Date.now();
const DOC = JSON.stringify({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "placeholder text" }] }],
});
const TITLES = [
  "नमुना रोजाइ एक (placeholder)",
  "Placeholder favourite two",
  "नमुना रोजाइ तीन (placeholder)",
  "Placeholder favourite four",
] as const;
const ids: string[] = [];

test.describe.configure({ mode: "serial" });

function seedPublished(i: number): string {
  const lang = i % 2 === 0 ? "ne" : "en";
  return sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, published_doc, published_version, published_at)
                values ('poem', 'published', ${quote(`e2e-favourite-${i}-${run}`)}, '${lang}',
                        ${quote(TITLES[i]!)}, ${quote(DOC)}::jsonb, 1, now() - interval '1 minute')
                returning id),
          d as (insert into public.work_drafts (work_id, title, doc)
                select id, ${quote(TITLES[i]!)}, ${quote(DOC)}::jsonb from w)
     select id from w`,
  );
}

const dbOrder = () =>
  sql(
    `select coalesce(string_agg(id::text, ',' order by featured_rank), '') from public.works
     where featured_rank is not null`,
  );

const titleOf = (id: string) => TITLES[ids.indexOf(id)]!;
const panel = (page: Page) => page.getByTestId("favourites-panel");
const rows = (page: Page) => panel(page).getByTestId("favourite");

async function add(page: Page, id: string) {
  const form = panel(page).getByTestId("add-favourite");
  await form.getByLabel("Add a favourite").selectOption(id);
  await form.getByRole("button", { name: "Add" }).click();
  await expect(rows(page).filter({ hasText: titleOf(id) })).toBeVisible();
}

/**
 * Checks the home page's favourites, in order. The section and its titles stream in after the
 * page loads, so the checks wait (retrying assertions); "none" waits for the recent works,
 * which render in the same Suspense boundary, before checking the section is absent.
 */
async function expectHomeFavourites(page: Page, titles: string[]) {
  await page.goto("/en");
  const section = page.getByTestId("favourites");
  if (titles.length === 0) {
    await expect(page.getByTestId("home-recent")).toBeVisible();
    await expect(section).toHaveCount(0);
    return;
  }
  await expect(section.getByRole("heading", { level: 3 })).toHaveText(titles);
}

test("sign in once and create placeholder published works", async ({ page, context }) => {
  await signInWithCode(page);
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });
  sql(`update public.works set featured_rank = null where featured_rank is not null`);
  for (let i = 0; i < TITLES.length; i++) ids.push(seedPublished(i));
});

test.describe("home favourites", () => {
  test.use({ storageState: STORAGE });

  test("with none chosen, the home page has no favourites section", async ({ page }) => {
    await expectHomeFavourites(page, []);
  });

  test("add, reorder and remove on the dashboard; the home page follows", async ({ page }) => {
    const [a, b, c] = ids as [string, string, string];
    await page.goto("/admin");
    await expect(panel(page)).toContainText("No favourites chosen.");

    await add(page, a);
    await add(page, b);
    await add(page, c);
    expect(dbOrder()).toBe([a, b, c].join(","));
    // Three chosen: the form gives way to a note; a fourth cannot be added.
    await expect(panel(page).getByTestId("favourites-full")).toBeVisible();
    await expect(panel(page).getByTestId("add-favourite")).toHaveCount(0);
    await expectHomeFavourites(page, [TITLES[0], TITLES[1], TITLES[2]]);

    // Move the third up, by keyboard: one call, saved in the new order.
    await page.goto("/admin");
    await panel(page)
      .getByRole("button", { name: `Move “${titleOf(c)}” up` })
      .press("Enter");
    await expect(page.getByTestId("favourites-message")).toContainText("moved to position 2");
    await expect.poll(dbOrder).toBe([a, c, b].join(","));
    await expectHomeFavourites(page, [TITLES[0], TITLES[2], TITLES[1]]);

    // Remove the first; the others move up; the form returns.
    await page.goto("/admin");
    await panel(page)
      .getByRole("button", { name: `Remove “${titleOf(a)}” from the favourites` })
      .click();
    await expect(page.getByTestId("favourites-message")).toContainText("Removed");
    await expect.poll(dbOrder).toBe([c, b].join(","));
    await expect(panel(page).getByTestId("add-favourite")).toBeVisible();
    await expectHomeFavourites(page, [TITLES[2], TITLES[1]]);

    // Every change is audited, one row per changed work: adding a, b and c (3), the move
    // (c 3→2, b 2→3) and the removal (a 1→none, c 2→1, b 3→2).
    expect(
      sql(
        `select count(*) from public.audit_log where action = 'work.settings_changed'
         and entity_id in (${[a, b, c].map(quote).join(", ")}) and meta ? 'featured_rank'`,
      ),
    ).toBe("8");
  });

  test("the panel passes axe", async ({ page }) => {
    await page.goto("/admin");
    const results = await new AxeBuilder({ page })
      .include("[data-testid=favourites-panel]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test("a favourite moved to Trash leaves the selection; none is left behind", async ({ page }) => {
    const [, b, c] = ids as [string, string, string];
    // Moving b to Trash (as the Trash function does: draft and deleted) clears its rank in the
    // same update; pgTAP 170 checks the same through trash_work and unpublish_work.
    sql(`update public.works set deleted_at = now(), status = 'draft' where id = ${quote(b)}`);
    expect(
      sql(`select coalesce(featured_rank::text, 'none') from public.works where id = ${quote(b)}`),
    ).toBe("none");
    expect(dbOrder()).toBe(c);

    // Clean up through the panel, so the home page cache is expired too.
    await page.goto("/admin");
    await panel(page)
      .getByRole("button", { name: `Remove “${titleOf(c)}” from the favourites` })
      .click();
    await expect(panel(page)).toContainText("No favourites chosen.");
    expect(dbOrder()).toBe("");
    await expectHomeFavourites(page, []);
  });
});
