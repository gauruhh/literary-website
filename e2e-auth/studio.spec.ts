import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { photoLike } from "../tests/support/media-fixtures";
import { adminNav, answer, createWork, openTab, quote, signInWithCode, sql } from "./support";

/**
 * The Author Studio's own pages and controls (P7-7 C to F) against the LOCAL stack, with one
 * fabricated placeholder work: the dashboard, the works list and its row menu, the form for a new
 * work, tabs, focus mode, the cover panel, and the menu on phones. What each action does to the
 * records is covered by the specs of its own feature.
 */
test.describe.configure({ mode: "serial" });

const run = Date.now();
const work = {
  kind: "story",
  lang: "en",
  title: `Placeholder studio story ${run}`,
  slug: `e2e-studio-${run}`,
  id: "",
};
const COVER = `placeholder-studio-cover-${run}.png`;
const STORAGE = "test-results/e2e-auth-studio-session.json";

const content = (page: Page) => page.locator("[data-ready] .literary-editor-content:visible");
const row = (page: Page) => page.getByTestId("work-row").filter({ hasText: work.title });
const cover = () =>
  sql(`select coalesce(cover_media_id::text, '') from public.works where id = ${quote(work.id)}`);

/** The whole page is scanned; `layer` names an open layer to check target sizes in, alone. */
async function accessible(page: Page, label: string, layer?: string) {
  const scan = () =>
    new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);
  const results = await (layer ? scan().disableRules(["target-size"]) : scan()).analyze();
  if (layer) {
    const inside = await new AxeBuilder({ page })
      .include(layer)
      .withRules(["target-size"])
      .analyze();
    results.violations.push(...inside.violations);
  }
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`),
    label,
  ).toEqual([]);
}

test("the dashboard leads to a new work of the chosen form; a wrong address is explained and nothing typed is lost", async ({
  page,
  context,
}) => {
  await signInWithCode(page);
  await page
    .getByRole("region", { name: "Create something new" })
    .getByRole("link", { name: "Story" })
    .click();
  await expect(page).toHaveURL(/\/admin\/works\/new\?kind=story$/);
  const form = page.locator("form.new-work[data-ready]:visible");
  await expect(form.locator('input[name="kind"][value="story"]')).toBeChecked();
  await accessible(page, "new work");

  // The web address follows a Latin title until the author writes another.
  await form.getByLabel("Title", { exact: true }).fill(work.title);
  await expect(form.getByLabel("Web address")).toHaveValue(`placeholder-studio-story-${run}`);

  // An address that another work has is refused by the server; every answer stays.
  const taken = sql("select slug from public.works order by created_at limit 1");
  if (taken) {
    await form.getByLabel("Web address").fill(taken);
    await form.getByRole("button", { name: "Create and open the editor" }).click();
    await expect(form.getByRole("alert").first()).toBeVisible();
    await expect(form.getByLabel("Title", { exact: true })).toHaveValue(work.title);
    await expect(form.locator('input[name="kind"][value="story"]')).toBeChecked();
  }
  work.id = await createWork(page, work);
  await expect(content(page)).toBeVisible();
  await context.storageState({ path: STORAGE });
});

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE });

  test("tabs: keyboard, address and reload; writing that is not saved yet survives a change of tab", async ({
    page,
  }) => {
    await page.goto(`/admin/works/${work.id}`);
    await expect(content(page)).toBeVisible();
    await content(page).click();
    await page.keyboard.type("Placeholder studio paragraph.");
    await openTab(page, "Details");
    await expect(page).toHaveURL(/#details$/);
    await expect(content(page)).toHaveCount(0);

    const tab = (name: string) => page.getByRole("tab", { name, exact: true });
    await tab("Details").press("ArrowLeft");
    await expect(tab("Details")).toHaveAttribute("aria-selected", "false");
    await tab("Details").press("Home");
    await expect(tab("Writing")).toBeFocused();
    await expect(tab("Writing")).toHaveAttribute("aria-selected", "true");
    await expect(content(page)).toHaveText("Placeholder studio paragraph.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator("[data-testid=save-status]:visible")).toHaveText(/^Saved at /);

    await openTab(page, "Access");
    await page.reload();
    await expect(tab("Access")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("access-panel")).toBeVisible();
    for (const name of ["Writing", "Details", "Access", "Translations", "History"]) {
      await openTab(page, name);
      await expect(page.getByRole("tabpanel")).toHaveCount(1);
      await accessible(page, name);
    }
  });

  test("focus mode leaves only the text and its toolbar; Escape brings the page back", async ({
    page,
  }) => {
    await page.goto(`/admin/works/${work.id}`);
    await expect(content(page)).toBeVisible();
    await page.getByRole("button", { name: "Focus", exact: true }).click();
    await expect(page.getByRole("button", { name: "Exit focus" })).toBeVisible();
    await expect(content(page)).toBeFocused();
    await expect(page.getByRole("tablist")).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Admin" })).toBeHidden();
    await expect(page.getByRole("toolbar", { name: "Formatting" })).toBeInViewport();
    await accessible(page, "focus mode");

    // The keyboard reaches nothing behind the text.
    for (let i = 0; i < 25; i += 1) {
      await page.keyboard.press("Shift+Tab");
      const outside = await page.evaluate(() => {
        const at = document.activeElement;
        return at && at !== document.body && !at.closest(".editor") ? at.outerHTML : null;
      });
      expect(outside).toBeNull();
    }
    // Escape first closes an open toolbar menu, then leaves the mode.
    const more = page.locator(".editor-menu summary", { hasText: "More" });
    await more.click();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await expect(page.getByRole("button", { name: "Exit focus" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Focus", exact: true })).toBeVisible();
    await expect(page.getByRole("tablist")).toBeVisible();
    // From within the text too, where the editor itself also handles the key.
    await page.getByRole("button", { name: "Focus", exact: true }).click();
    await content(page).click();
    await expect(content(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tablist")).toBeVisible();
    await expect(content(page)).toHaveText("Placeholder studio paragraph.");
  });

  test("coming back with the browser's Back shows the text as it was last written; a refresh does not interrupt", async ({
    page,
  }) => {
    const status = page.getByTestId("save-status").filter({ visible: true });
    const write = async (text: string) => {
      await content(page).click();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.type(text);
    };
    const stored = () =>
      sql(`select doc::text from public.work_drafts where work_id = ${quote(work.id)}`);
    await page.goto(`/admin/works/${work.id}`);
    await expect(content(page)).toHaveText("Placeholder studio paragraph.");
    let text = "Placeholder studio paragraph.";
    for (const [round, leave] of [
      ["preview", page.getByRole("link", { name: "Preview and publish" })],
      ["works", adminNav(page, "Works")],
    ] as const) {
      await write(` After ${round}.`);
      text += ` After ${round}.`;
      // Left at once: the last words are sent on the way out.
      await leave.filter({ visible: true }).first().click();
      await expect(page).not.toHaveURL(new RegExp(`${work.id}$`));
      await expect.poll(stored).toContain(`After ${round}.`);
      await page.goBack();
      await expect(content(page)).toHaveText(text);
      // Writing goes on from there: no false conflict, nothing overwritten.
      await write(" More.");
      text += " More.";
      await expect(status).toHaveText(/^Saved at /);
      await expect(page.getByText(/changed in another window/)).toHaveCount(0);
      expect(stored()).toContain(`After ${round}. More.`);
    }
    // The preview, opened again, shows the newest text.
    await page.getByRole("link", { name: "Preview and publish" }).first().click();
    await expect(page).toHaveURL(/\/preview$/);
    await expect(page.locator("main").filter({ visible: true })).toContainText(text);
    await page.goBack();

    // Saves fail; the page is refreshed (as after a cover or a description): the author goes on.
    await expect(content(page)).toHaveText(text);
    await page.route(`**/admin/works/${work.id}`, (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback(),
    );
    await write(" Unsaved.");
    await expect(status).toHaveText(/^Save failed/);
    await page.evaluate(() =>
      (window as unknown as { next: { router: { refresh(): void } } }).next.router.refresh(),
    );
    await page.waitForTimeout(1_500);
    await expect(page.getByText("Unsaved writing was found")).toHaveCount(0);
    await write(" Still writing.");
    await expect(content(page)).toHaveText(`${text} Unsaved. Still writing.`);
    await page.unroute(`**/admin/works/${work.id}`);
    await page.getByRole("button", { name: "Retry now" }).filter({ visible: true }).click();
    await expect(status).toHaveText(/^Saved at /);
    // As the next tests expect it.
    await content(page).click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Placeholder studio paragraph.");
    await expect.poll(stored).not.toContain("Unsaved");
  });

  test("a form that is refused, or cannot be sent, keeps what was typed and the page around it", async ({
    page,
  }) => {
    await page.goto("/admin/collections");
    const form = page.locator("form[data-ready]").filter({ visible: true });
    const title = form.getByLabel("Title");
    const address = form.getByLabel("Web address");
    await form.getByLabel("Kind").selectOption("collection");
    await title.fill("Placeholder kept title");
    await address.fill("Not An Address");
    const create = form.getByRole("button", { name: "Create" });
    const kept = async () => {
      await expect(title).toHaveValue("Placeholder kept title");
      await expect(address).toHaveValue("Not An Address");
      await expect(form.getByLabel("Kind")).toHaveValue("collection");
    };
    await create.click();
    await expect(form.getByRole("alert")).toBeVisible();
    await kept();

    await page.route("**/admin/collections", (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback(),
    );
    await create.click();
    await expect(form.getByRole("alert")).toContainText("could not be reached");
    await kept();
    await expect(
      page.getByRole("heading", { level: 1, name: "Collections and series" }),
    ).toBeVisible();
  });

  test("a wrong address in the Studio says so instead of staying blank", async ({ page }) => {
    await page.goto("/admin/no-such-page");
    await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toBeVisible();
    await expect(page.locator("main a").filter({ visible: true }).first()).toBeVisible();
  });

  test("the cover panel: a preview before anything is sent, then the cover; removing it asks", async ({
    page,
  }) => {
    await page.goto(`/admin/works/${work.id}`);
    await openTab(page, "Details");
    const panel = page.getByTestId("cover-panel");
    const input = panel.locator('input[type="file"]');
    await expect(input).toBeEnabled();

    await input.setInputFiles({
      name: "placeholder.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Placeholder, not a picture."),
    });
    await expect(panel.getByRole("alert")).toBeVisible();
    await expect(panel.getByTestId("cover-upload")).toHaveCount(0);

    await input.setInputFiles({
      name: COVER,
      mimeType: "image/png",
      buffer: await photoLike(1000, 1500, "png"),
    });
    const preview = panel.getByTestId("cover-preview");
    await expect(preview).toBeVisible();
    // The whole picture, in its own proportion.
    const shape = (await preview.boundingBox())!;
    expect(shape.width / shape.height).toBeCloseTo(1000 / 1500, 1);
    expect(sql(`select count(*) from public.media where filename = ${quote(COVER)}`)).toBe("0");

    await panel.getByTestId("cover-upload").click();
    await expect(panel.getByTestId("cover-current")).toBeVisible({ timeout: 120_000 });
    expect(cover()).not.toBe("");
    await accessible(page, "cover panel");

    await panel.getByTestId("cover-remove").click();
    expect(await answer(page, false)).toContain("Its file stays in the media library.");
    expect(cover()).not.toBe("");
    await panel.getByTestId("cover-remove").click();
    await answer(page);
    await expect(panel.getByTestId("cover-current")).toHaveCount(0);
    expect(cover()).toBe("");
    expect(
      sql(
        `select count(*) from public.media where filename = ${quote(COVER)} and role = 'original'`,
      ),
    ).toBe("1");
  });

  test("the works list: search, filters and the actions of a row", async ({ page }) => {
    await page.goto("/admin/works");
    await page.getByLabel("Find a work by title").fill(String(run));
    await page.getByRole("button", { name: "Search the works" }).click();
    await expect(page).toHaveURL(new RegExp(`q=${run}`));
    await expect(row(page)).toBeVisible();
    // Another form: the work is not in it; the filter form keeps the search.
    // Choosing applies at once, as soon as the page's script is ready (before, the button does).
    await expect(async () => {
      await page.getByRole("combobox", { name: "Form", exact: true }).selectOption("poem");
      await expect(page).toHaveURL(/form=poem/, { timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await expect(row(page)).toHaveCount(0);
    await page.getByRole("link", { name: "Reset filters" }).click();
    await expect(page).toHaveURL(/\/admin\/works$/);
    await page
      .getByRole("navigation", { name: "Works by status" })
      .getByRole("link", { name: /Draft/ })
      .click();
    await expect(page).toHaveURL(/status=draft/);
    await expect(row(page)).toBeVisible();

    await accessible(page, "works list");
    const menu = row(page).getByLabel("More actions");
    await menu.click();
    await expect(row(page).getByRole("link", { name: "Export (ZIP)" })).toBeVisible();
    // Only a published work can be unpublished.
    await expect(row(page).getByRole("button", { name: "Unpublish" })).toHaveCount(0);
    // The open menu lies over the rows below and may leave part of a button there in view. Target
    // sizes are therefore checked on the closed list (above) and inside the open menu.
    await accessible(page, "row menu", ".row-menu[open]");
    await page.keyboard.press("Escape");
    await expect(row(page).getByRole("link", { name: "Export (ZIP)" })).toBeHidden();
    await expect(menu).toBeFocused();

    await menu.click();
    await row(page).getByRole("button", { name: "Move to Trash" }).click();
    expect(await answer(page, false)).toContain("Move this work to Trash?");
    expect(sql(`select deleted_at is null from public.works where id = ${quote(work.id)}`)).toBe(
      "t",
    );
    // Escape answers the question only: the menu it came from stays open.
    await row(page).getByRole("button", { name: "Move to Trash" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(row(page).getByRole("link", { name: "Export (ZIP)" })).toBeVisible();

    await row(page).getByRole("link", { name: "Version history" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/works/${work.id}#history$`));
    await expect(page.getByRole("tab", { name: "History", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("the dashboard shows the draft to go on with and the full activity record", async ({
    page,
  }) => {
    await page.goto("/admin");
    await expect(
      page
        .getByRole("region", { name: "Continue writing" })
        .getByRole("link", { name: work.title }),
    ).toHaveAttribute("href", `/admin/works/${work.id}`);
    await expect(page.getByTestId("audit-log")).toBeHidden();
    await page.getByText("Full record (last 20)").click();
    await expect(page.getByTestId("audit-log")).toBeVisible();
    await accessible(page, "dashboard");
  });

  test("on phones one button opens the sections, and no page is wider than the window", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin");
    const button = page
      .getByRole("navigation", { name: "Admin" })
      .getByRole("button", { name: /^Menu/ });
    await expect(adminNav(page, "Works")).toBeHidden();
    await expect(async () => {
      if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
      await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
    }).toPass({ timeout: 20_000 });
    await expect(adminNav(page, "Works")).toBeVisible();
    await accessible(page, "open menu");
    await page.keyboard.press("Escape");
    await expect(adminNav(page, "Works")).toBeHidden();
    await expect(button).toBeFocused();
    await button.click();
    await adminNav(page, "Works").click();
    await expect(page).toHaveURL(/\/admin\/works$/);
    await expect(adminNav(page, "Collections")).toBeHidden();

    const pages = [
      "/admin",
      "/admin/works",
      "/admin/works/new",
      `/admin/works/${work.id}`,
      `/admin/works/${work.id}#details`,
      `/admin/works/${work.id}/preview`,
      "/admin/collections",
      "/admin/media",
      "/admin/media/manga-check",
      "/admin/comments",
      "/admin/analytics",
      "/admin/trash",
    ];
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const path of pages) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        const wide = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(wide, `${path} at ${width} px`).toBeLessThanOrEqual(0);
      }
    }
  });
});
