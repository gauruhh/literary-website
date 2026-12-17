import { existsSync, mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { tallManga } from "../tests/support/manga-fixtures";
import { quote, signInWithCode, sql } from "./support";

/**
 * P7-5 Batch C (owner, 2026-12-17): the manga reader with imported pages much taller than the
 * screen, against the LOCAL stack. The side arrows stay reachable along the whole page and never
 * cover it; every kind of page turn shows the top of the new page with the page counter, and
 * opening the reader or changing a setting does not move it; the reader's three themes with the
 * site light and dark; zoom from 50% to 400% scales the whole page evenly without reflow and
 * keeps the place in view; the page turns after the page and the next chapter on the last page;
 * phone and desktop, both directions, all three layouts; the Author Studio preview. Also the
 * owner's two checks: the clipped "J"/"j" against the original file's own rendering, and where
 * the grey band behind the page number comes from. FABRICATED placeholder manga only.
 */

const run = Date.now();
const work = {
  slug: `e2e-tall-${run}`,
  title: "नमुना लामो मङ्गा (placeholder tall manga)",
  id: "",
};
const chapters: Record<string, string> = {};
const STORAGE = "test-results/e2e-auth-manga-reader-session.json";
const TEXT = tallManga(3);
const LIGHT = { bg: "rgb(247, 244, 236)", fg: "rgb(41, 38, 32)" };
const DARK = { bg: "rgb(22, 22, 22)", fg: "rgb(239, 233, 222)" };
/** The owner's report: a 487 px tall window. 1024 px wide, so "Two pages" is available. */
const DESKTOP = { width: 1024, height: 487 };
const PHONE = { width: 390, height: 664 };
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

function record(testInfo: TestInfo, name: string, value: unknown) {
  void testInfo.attach(name, {
    body: JSON.stringify(value, null, 2),
    contentType: "application/json",
  });
  process.stdout.write(`[measure] ${name}: ${JSON.stringify(value)}\n`);
}

const file = (name: string, text: string) => ({
  name,
  mimeType: "text/html",
  buffer: Buffer.from(text, "utf8"),
});

async function addChapter(page: Page, slug: string) {
  await page.goto(`/admin/works/${work.id}`);
  await page.getByLabel("Chapter title").fill(`नमुना अध्याय ${slug} (placeholder)`);
  await page.getByLabel("Chapter web address").fill(slug);
  await page.getByRole("button", { name: "Add chapter" }).click();
  await expect(page).toHaveURL(/\/chapters\/[0-9a-f-]{36}$/);
  chapters[slug] = new URL(page.url()).pathname.split("/").pop()!;
}

async function importAndPublish(page: Page, slug: string) {
  const chapterUrl = `/admin/works/${work.id}/chapters/${chapters[slug]}`;
  await page.goto(chapterUrl);
  const importer = page.getByTestId("manga-importer");
  await expect(importer.getByLabel("HTML or SVG manga file")).toBeEnabled();
  await importer.getByLabel("HTML or SVG manga file").setInputFiles(file("tall.html", TEXT));
  await expect(importer.getByRole("heading", { name: "Found 3 pages" })).toBeVisible();
  await importer.getByRole("button", { name: /^Import 3 pages into this chapter$/ }).click();
  await expect(importer.getByTestId("import-done")).toBeVisible({ timeout: 120_000 });
  await page.goto(chapterUrl);
  const gate = page.getByTestId("import-confirmation");
  await expect(gate.getByRole("button", { name: "Confirm the imported appearance" })).toBeEnabled();
  if ((await gate.getByRole("checkbox").count()) > 0) await gate.getByRole("checkbox").check();
  await gate.getByRole("button", { name: "Confirm the imported appearance" }).click();
  await expect(page.getByTestId("import-confirmation")).toHaveAttribute("data-confirmed", "yes");
  await page.goto(`${chapterUrl}/preview`);
  await page.getByRole("button", { name: "Publish this version" }).click();
  await expect(page).toHaveURL(/\?published=1$/);
}

/** A fresh visitor (nothing remembered) at a size, a device scheme and a site theme. */
async function visit(
  browser: Browser,
  path: string,
  viewport: { width: number; height: number },
  options: { device?: "light" | "dark"; site?: "light" | "dark" } = {},
) {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport,
    colorScheme: options.device ?? "light",
  });
  if (options.site) {
    await context.addInitScript((theme) => localStorage.setItem("theme", theme), options.site);
  }
  const page = await context.newPage();
  await page.goto(path);
  const reader = page.getByTestId("manga-reader");
  await ready(reader);
  return { context, page, reader };
}

async function ready(reader: Locator) {
  await expect(reader.getByTestId("manga-page").first()).toContainText("Placeholder tall page");
  await expect(reader.getByTestId("reader-pages")).toHaveAttribute("data-measured", "");
}

const box = async (locator: Locator) => (await locator.boundingBox())!;
const scrollTo = (page: Page, y: number) =>
  page.evaluate((top) => window.scrollTo(0, Math.max(0, top)), y);
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);
/** The pages' box in document coordinates. */
const stageBox = (reader: Locator) =>
  reader.getByTestId("reader-pages").evaluate((element) => {
    const r = element.getBoundingClientRect();
    return { top: r.top + window.scrollY, height: r.height, left: r.left, width: r.width };
  });
const frameArrow = (reader: Locator, name: "Previous page" | "Next page") =>
  reader.getByTestId("page-frame").getByRole("button", { name });

/** Both side arrows in view and beside the page, with the page's top, middle and bottom shown. */
async function arrowsReachable(page: Page, reader: Locator, label: string) {
  const height = page.viewportSize()!.height;
  const stage = await stageBox(reader);
  expect(stage.height, `${label}: the page is taller than the screen`).toBeGreaterThan(
    height * 1.5,
  );
  const positions = {
    top: stage.top,
    middle: stage.top + stage.height / 2 - height / 2,
    bottom: stage.top + stage.height - height,
  };
  for (const [where, y] of Object.entries(positions)) {
    await scrollTo(page, y);
    const area = await box(reader.getByTestId("reader-viewport"));
    for (const name of ["Previous page", "Next page"] as const) {
      const arrow = await box(frameArrow(reader, name));
      const at = `${label}, ${where}, ${name}`;
      expect(arrow.y, at).toBeGreaterThanOrEqual(0);
      expect(arrow.y + arrow.height, at).toBeLessThanOrEqual(height);
      const beside = arrow.x + arrow.width <= area.x + 1 || arrow.x >= area.x + area.width - 1;
      expect(beside, `${at}: beside the page, never over it`).toBe(true);
    }
  }
}

/** After a turn: the new page's top with the page counter in view. */
async function expectTurned(page: Page, reader: Locator, counter: string, label: string) {
  await expect(reader.getByTestId("page-counter"), label).toHaveText(counter);
  const height = page.viewportSize()!.height;
  await expect
    .poll(
      async () => {
        const c = await box(reader.getByTestId("page-counter"));
        return c.y >= 0 && c.y <= height / 2;
      },
      { message: `${label}: the page counter is in view` },
    )
    .toBe(true);
  const stage = await box(reader.getByTestId("reader-pages"));
  expect(stage.y, `${label}: the top of the page is in view`).toBeGreaterThanOrEqual(0);
  expect(stage.y, `${label}: the top of the page is in view`).toBeLessThan(height);
}

async function swipe(page: Page, reader: Locator, towards: "left" | "right") {
  const area = await box(reader.getByTestId("reader-viewport"));
  const y = page.viewportSize()!.height / 2;
  const [from, to] = towards === "left" ? [0.8, 0.2] : [0.2, 0.8];
  await page.mouse.move(area.x + area.width * from, y);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * to, y, { steps: 5 });
  await page.mouse.up();
}

/** Keys go to the reader only when no form control has the focus (a select takes them). */
const unfocus = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

/** Every kind of page turn, each from far down the page. */
async function everyTurn(page: Page, reader: Locator, dir: "ltr" | "rtl", label: string) {
  const forwardKey = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
  const bottom = async () => {
    const stage = await stageBox(reader);
    await scrollTo(page, stage.top + stage.height - page.viewportSize()!.height);
  };
  const middle = async () => {
    const stage = await stageBox(reader);
    await scrollTo(page, stage.top + stage.height / 2 - page.viewportSize()!.height / 2);
  };
  await expect(reader.getByTestId("page-counter")).toHaveText("Page 1 of 3");
  await middle();
  await frameArrow(reader, "Next page").click();
  await expectTurned(page, reader, "Page 2 of 3", `${label}: side arrow`);
  await reader.getByTestId("turn-previous").scrollIntoViewIfNeeded();
  await reader.getByTestId("turn-previous").click();
  await expectTurned(page, reader, "Page 1 of 3", `${label}: button after the page`);
  await bottom();
  await page.keyboard.press(forwardKey);
  await expectTurned(page, reader, "Page 2 of 3", `${label}: ${forwardKey}`);
  await middle();
  await swipe(page, reader, dir === "rtl" ? "right" : "left");
  await expectTurned(page, reader, "Page 3 of 3", `${label}: swipe`);
  await bottom();
  await reader.getByLabel("Page", { exact: true }).selectOption({ label: "1" });
  await expectTurned(page, reader, "Page 1 of 3", `${label}: page selector`);
  await unfocus(page);
  await bottom();
  await page.keyboard.press("End");
  await expectTurned(page, reader, "Page 3 of 3", `${label}: End`);
  await bottom();
  await page.keyboard.press("Home");
  await expectTurned(page, reader, "Page 1 of 3", `${label}: Home`);
}

/** The first bubble's text: its rendered height and width, and the bubble's box. */
const measureText = (reader: Locator) =>
  reader
    .locator(".say")
    .first()
    .evaluate((bubble) => {
      const range = document.createRange();
      range.selectNodeContents(bubble);
      const text = range.getBoundingClientRect();
      const outer = bubble.getBoundingClientRect();
      return { text: text.height, textWidth: text.width, width: outer.width, height: outer.height };
    });

/** Where the middle of the screen falls on the pages (0–1 across and down). */
const placeInView = (page: Page) =>
  page.evaluate(
    ([pages, area]) => {
      const stage = document.querySelector<HTMLElement>(pages)!.getBoundingClientRect();
      const scroller = document.querySelector<HTMLElement>(area)!.getBoundingClientRect();
      return {
        x: (scroller.left + scroller.width / 2 - stage.left) / stage.width,
        y: (window.innerHeight / 2 - stage.top) / stage.height,
      };
    },
    [
      "[data-testid=manga-reader] [data-reader-page]",
      "[data-testid=manga-reader] [data-testid=reader-viewport]",
    ] as const,
  );

async function pinch(reader: Locator, from: number, to: number) {
  await reader.getByTestId("reader-viewport").evaluate(
    (element, [start, end]) => {
      const r = element.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = Math.max(r.top, 0) + 120;
      const fire = (type: string, id: number, at: number) =>
        element.dispatchEvent(
          new PointerEvent(type, {
            pointerId: id,
            pointerType: "touch",
            isPrimary: id === 1,
            clientX: at,
            clientY: y,
            bubbles: true,
          }),
        );
      fire("pointerdown", 1, x - start / 2);
      fire("pointerdown", 2, x + start / 2);
      fire("pointermove", 2, x - start / 2 + end);
      fire("pointerup", 2, x - start / 2 + end);
      fire("pointerup", 1, x - start / 2);
    },
    [from, to] as const,
  );
}

const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/* ── Setup ─────────────────────────────────────────────────────────────────────────────── */

test("set up: a placeholder manga work with two long chapters, published", async ({
  page,
  context,
}) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await signInWithCode(page);
  await page.goto("/admin/works/new");
  await expect(page.locator("form[data-ready]:visible")).toBeVisible();
  await page.getByLabel("Form").selectOption("manga");
  await page.getByLabel("Language of the text").selectOption("en");
  await page.getByLabel("Title", { exact: true }).fill(work.title);
  await page.getByLabel("Web address").fill(work.slug);
  await page.getByRole("button", { name: "Create and open the editor" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/[0-9a-f-]{36}$/);
  work.id = new URL(page.url()).pathname.split("/").pop()!;
  for (const slug of ["tall-a", "tall-b"]) await addChapter(page, slug);
  await importAndPublish(page, "tall-a");
  await page.goto(`/admin/works/${work.id}/preview`);
  await page.getByRole("button", { name: "Publish this version" }).click();
  await expect(page).toHaveURL(/\?published=1$/);
  await importAndPublish(page, "tall-b");
  expect(
    sql(
      `select string_agg(status::text, ',' order by position) from public.work_sections where work_id = ${quote(work.id)}`,
    ),
  ).toBe("published,published");
  if (!existsSync("test-results")) mkdirSync("test-results");
  await context.storageState({ path: STORAGE });
});

/* ── Visitors ──────────────────────────────────────────────────────────────────────────── */

test.describe("long pages in the public reader", () => {
  const chapterA = () => `/en/works/${work.slug}/tall-a`;

  test("arrows along the whole page, every page turn, no jump on opening or settings", async ({
    browser,
  }) => {
    for (const [name, viewport] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ] as const) {
      for (const dir of ["ltr", "rtl"] as const) {
        const label = `${name} ${dir}`;
        const { context, page, reader } = await visit(browser, chapterA(), viewport);
        // Opening does not move the page.
        expect(await scrollY(page), `${label}: opening`).toBe(0);
        if (dir === "rtl") {
          if (name === "phone") await reader.getByTestId("reader-options-toggle").click();
          await reader.getByLabel("Reading direction").selectOption("rtl");
          if (name === "phone") await reader.getByTestId("reader-options-toggle").click();
        }
        await arrowsReachable(page, reader, `${label}, 100%`);
        // The page turns follow the reading direction: next on the right (ltr) or left (rtl).
        const previous = await box(reader.getByTestId("turn-previous"));
        const next = await box(reader.getByTestId("turn-next"));
        expect(dir === "rtl" ? next.x < previous.x : next.x > previous.x, label).toBe(true);
        const nextArrow = await box(frameArrow(reader, "Next page"));
        const area = await box(reader.getByTestId("reader-viewport"));
        expect(dir === "rtl" ? nextArrow.x < area.x : nextArrow.x > area.x, label).toBe(true);
        await everyTurn(page, reader, dir, label);
        // Settings do not move the page.
        const theme = reader.getByLabel("Theme");
        if (name === "phone") await reader.getByTestId("reader-options-toggle").click();
        await theme.scrollIntoViewIfNeeded();
        const before = await scrollY(page);
        await theme.selectOption("dark");
        await reader.getByLabel("Reading direction").selectOption(dir === "rtl" ? "ltr" : "rtl");
        expect(await scrollY(page), `${label}: settings`).toBe(before);
        // At 200% the arrows are still reachable and the document never scrolls sideways.
        await unfocus(page);
        for (let i = 0; i < 3; i += 1)
          await reader.getByRole("button", { name: "Zoom in" }).click();
        await expect(reader).toHaveAttribute("data-zoom", "2");
        await arrowsReachable(page, reader, `${label}, 200%`);
        expect(await noSidewaysScroll(page), `${label}: 200%`).toBeLessThanOrEqual(0);
        await context.close();
      }
    }
    // 320 px: nothing scrolls sideways at 100%.
    const narrow = await visit(browser, chapterA(), { width: 320, height: 640 });
    expect(await noSidewaysScroll(narrow.page)).toBeLessThanOrEqual(0);
    await narrow.context.close();
  });

  test("themes: Light, Dark and As the device, with the site light and dark", async ({
    browser,
  }) => {
    for (const site of ["light", "dark"] as const) {
      // The device is set the other way, so "As the device" cannot pass by following the site.
      const device = site === "light" ? "dark" : "light";
      const { context, page, reader } = await visit(browser, chapterA(), DESKTOP, {
        site,
        device,
      });
      await expect(page.locator("html")).toHaveAttribute("data-theme", site);
      for (const choice of ["light", "dark", "system"] as const) {
        const label = `site ${site}, device ${device}, reader ${choice}`;
        await reader.getByLabel("Theme").selectOption(choice);
        const expected = (choice === "system" ? device : choice) === "dark" ? DARK : LIGHT;
        await expect(reader, label).toHaveAttribute(
          "data-theme",
          choice === "system" ? device : choice,
        );
        const seen = await reader.evaluate((element) => {
          const style = (node: Element) => getComputedStyle(node);
          const select = element.querySelector("select")!;
          const turn = element.querySelector("[data-testid=turn-next]")!;
          const art = element.querySelector(".pg")!;
          const bubble = element.querySelector(".say")!;
          return {
            bg: style(element).backgroundColor,
            fg: style(element).color,
            select: style(select).color,
            turn: style(turn).color,
            art: style(art).backgroundColor,
            bubble: `${style(bubble).color} on ${style(bubble).backgroundColor}`,
          };
        });
        expect(seen.bg, label).toBe(expected.bg);
        expect(seen.fg, label).toBe(expected.fg);
        expect(seen.select, `${label}: controls`).toBe(expected.fg);
        expect(seen.turn, `${label}: page turns`).toBe(expected.fg);
        // The artwork keeps its own colours.
        expect(seen.art, `${label}: artwork`).toBe("rgb(255, 253, 245)");
        expect(seen.bubble, `${label}: bubble`).toBe("rgb(0, 0, 0) on rgb(255, 255, 255)");
        const scan = await new AxeBuilder({ page })
          .withTags(AXE_TAGS)
          .include("[data-testid=manga-reader]")
          .exclude("[data-testid=manga-page]")
          .analyze();
        expect(scan.violations.map((v) => `${label} ${v.id}: ${v.nodes.length}`)).toEqual([]);
      }
      await context.close();
    }
  });

  test("zoom: 50% to 400%, the whole page evenly, no reflow, the same place in view", async ({
    browser,
  }, testInfo) => {
    const results: Record<string, unknown> = {};
    for (const [name, viewport] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ] as const) {
      const { context, page, reader } = await visit(browser, chapterA(), viewport);
      const zoomIn = reader.getByRole("button", { name: "Zoom in" });
      const zoomOut = reader.getByRole("button", { name: "Zoom out" });
      if (name === "phone") await reader.getByTestId("reader-options-toggle").click();
      const at100 = await measureText(reader);
      if (name === "desktop") {
        // 16 px text on one line: the rendered text is about one 16 px line high.
        expect(at100.text).toBeGreaterThan(14);
        expect(at100.text).toBeLessThan(26);
      }
      // 75% and 50% (buttons), then the percentage button returns to 100%.
      await zoomOut.click();
      await expect(reader).toHaveAttribute("data-zoom", "0.75");
      await zoomOut.click();
      await expect(reader).toHaveAttribute("data-zoom", "0.5");
      await expect(zoomOut).toBeDisabled();
      const at50 = await measureText(reader);
      // Smaller than the screen: centred.
      const stage50 = await box(reader.locator("[data-reader-page]").first());
      const area = await box(reader.getByTestId("reader-viewport"));
      expect(
        Math.abs(stage50.x + stage50.width / 2 - (area.x + area.width / 2)),
        `${name}: centred at 50%`,
      ).toBeLessThanOrEqual(2);
      await reader.getByTestId("zoom-level").click();
      await expect(reader).toHaveAttribute("data-zoom", "1");
      // 200% by keys, from the middle of the page: the same place stays in view.
      const stage = await stageBox(reader);
      await scrollTo(page, stage.top + stage.height / 2 - viewport.height / 2);
      const place = await placeInView(page);
      for (let i = 0; i < 3; i += 1) await page.keyboard.press("+");
      await expect(reader).toHaveAttribute("data-zoom", "2");
      const at200 = await measureText(reader);
      const placed = await placeInView(page);
      expect(Math.abs(placed.x - place.x), `${name}: same place across`).toBeLessThanOrEqual(0.03);
      expect(Math.abs(placed.y - place.y), `${name}: same place down`).toBeLessThanOrEqual(0.03);
      // Every edge of the larger page can be reached; the document itself never scrolls sideways.
      const scroller = reader.getByTestId("reader-viewport");
      await scroller.evaluate((element) => (element.scrollLeft = 0));
      const start = await box(reader.locator("[data-reader-page]").first());
      const view = await box(scroller);
      expect(Math.abs(start.x - view.x), `${name}: left edge`).toBeLessThanOrEqual(2);
      await scroller.evaluate((element) => (element.scrollLeft = element.scrollWidth));
      const end = await box(reader.locator("[data-reader-page]").first());
      expect(
        Math.abs(end.x + end.width - (view.x + view.width)),
        `${name}: right edge`,
      ).toBeLessThanOrEqual(2);
      expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0);
      // Evenly scaled, nothing reflowed: text, bubble and page all scale by the zoom.
      for (const [zoom, m] of [
        [0.5, at50],
        [2, at200],
      ] as const) {
        expect(m.text / at100.text, `${name} ${zoom}: text height`).toBeCloseTo(zoom, 1);
        expect(m.textWidth / at100.textWidth, `${name} ${zoom}: text width`).toBeCloseTo(zoom, 1);
        expect(m.width / at100.width, `${name} ${zoom}: bubble width`).toBeCloseTo(zoom, 1);
        expect(m.height / at100.height, `${name} ${zoom}: bubble height`).toBeCloseTo(zoom, 1);
      }
      expect(stage50.width / start.width).toBeCloseTo(0.25, 1);
      results[name] = { at50, at100, at200, place, placed };
      // Keys: 0 back to 100%, - to 75%; pinch out to 200% and in to 50% (the same steps).
      await page.keyboard.press("0");
      await expect(reader).toHaveAttribute("data-zoom", "1");
      await page.keyboard.press("-");
      await expect(reader).toHaveAttribute("data-zoom", "0.75");
      await page.keyboard.press("0");
      await pinch(reader, 100, 200);
      await expect(reader).toHaveAttribute("data-zoom", "2");
      await pinch(reader, 200, 50);
      await expect(reader).toHaveAttribute("data-zoom", "0.5");
      await expect(zoomIn).toBeEnabled();
      await context.close();
    }
    record(testInfo, "P7-5 Batch C zoom: rendered text and bubble (CSS px)", results);
  });

  test("layouts: two pages and scroll; the next chapter after the last page", async ({
    browser,
  }) => {
    const { context, page, reader } = await visit(browser, chapterA(), DESKTOP);
    // Two pages (from 64rem).
    await reader.getByLabel("Layout").selectOption("spread");
    await unfocus(page);
    await expect(reader).toHaveAttribute("data-mode", "spread");
    await expect(reader.getByTestId("page-counter")).toHaveText("Pages 1–2 of 3");
    await ready(reader);
    await arrowsReachable(page, reader, "spread");
    const pair = reader.getByTestId("manga-page");
    await expect(pair).toHaveCount(2);
    await reader.getByTestId("turn-next").scrollIntoViewIfNeeded();
    // The last view of this chapter: its way on is the next chapter.
    const onward = reader.getByTestId("turn-chapter");
    await reader.getByTestId("turn-next").click();
    await expectTurned(page, reader, "Page 3 of 3", "spread: button after the pages");
    await expect(onward).toBeVisible();
    await expect(onward).toContainText("Next chapter");
    await expect(onward).toContainText("नमुना अध्याय tall-b (placeholder)");
    await expect(reader.getByTestId("turn-next")).toHaveCount(0);
    const base = await measureText(reader);
    await reader.getByRole("button", { name: "Zoom in" }).click();
    await expect(reader).toHaveAttribute("data-zoom", "1.25");
    expect((await measureText(reader)).text / base.text).toBeCloseTo(1.25, 1);
    await page.keyboard.press("0");
    // Scroll: every page, full width at 100%; zoom scales them too; the next chapter at the end.
    await reader.getByLabel("Layout").selectOption("vertical");
    await unfocus(page);
    await expect(reader.locator("[data-reader-page]")).toHaveCount(3);
    await expect(reader.getByTestId("manga-page")).toHaveCount(3);
    const column = await box(reader.getByTestId("reader-viewport"));
    const first = await box(reader.locator("[data-reader-page]").first());
    expect(Math.abs(first.width - column.width)).toBeLessThanOrEqual(2);
    const before = await measureText(reader);
    await reader.getByRole("button", { name: "Zoom out" }).click();
    await reader.getByRole("button", { name: "Zoom out" }).click();
    await expect(reader).toHaveAttribute("data-zoom", "0.5");
    expect((await measureText(reader)).text / before.text).toBeCloseTo(0.5, 1);
    await page.keyboard.press("0");
    await expect(onward).toBeVisible();
    await onward.click();
    await expect(page).toHaveURL(new RegExp(`/en/works/${work.slug}/tall-b`));
    await ready(page.getByTestId("manga-reader"));
    await context.close();
    // The last chapter: no way on after its last page.
    const last = await visit(browser, `/en/works/${work.slug}/tall-b#p-3`, DESKTOP);
    await expect(last.reader.getByTestId("page-counter")).toHaveText("Page 3 of 3");
    await expect(last.reader.getByTestId("turn-next")).toBeDisabled();
    await expect(last.reader.getByTestId("turn-chapter")).toHaveCount(0);
    await last.context.close();
  });

  test("check: bubble letters and the page-number band match the original file", async ({
    browser,
  }, testInfo) => {
    // The reader at 100%, wide enough for the file's 640 px pages.
    const { context, page, reader } = await visit(browser, chapterA(), {
      width: 1280,
      height: 900,
    });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    // The original file rendered by the browser itself, with the same font files (the file
    // links Google Fonts; the reader serves the same families from our origin).
    const faces = await page.evaluate(() => {
      const found: { family: string; url: string; weight: string; range: string }[] = [];
      for (const sheet of [...document.styleSheets]) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of [...rules]) {
          if (!(rule instanceof CSSFontFaceRule)) continue;
          const name = rule.style.getPropertyValue("font-family");
          if (/fallback/i.test(name)) continue;
          const family = /patrick/i.test(name)
            ? "Patrick Hand"
            : /bangers/i.test(name)
              ? "Bangers"
              : null;
          const url = /url\("?([^")]+)"?\)/.exec(rule.style.getPropertyValue("src"))?.[1];
          if (!family || !url) continue;
          found.push({
            family,
            url: new URL(url, location.href).href,
            weight: rule.style.getPropertyValue("font-weight") || "400",
            range: rule.style.getPropertyValue("unicode-range"),
          });
        }
      }
      return found;
    });
    expect(faces.map((face) => face.family)).toEqual(
      expect.arrayContaining(["Patrick Hand", "Bangers"]),
    );
    const css = (
      await Promise.all(
        faces.map(async (face) => {
          const body = await (await page.request.get(face.url)).body();
          const range = face.range ? `unicode-range:${face.range};` : "";
          return `@font-face{font-family:"${face.family}";src:url(data:font/woff2;base64,${body.toString("base64")}) format("woff2");font-weight:${face.weight};font-style:normal;font-display:block;${range}}`;
        }),
      )
    ).join("\n");
    const original = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await original.route("https://fonts.googleapis.com/**", (route) =>
      route.fulfill({ contentType: "text/css", body: css }),
    );
    await original.setContent(TEXT, { waitUntil: "load" });
    await original.evaluate(() => document.fonts.ready.then(() => undefined));

    const PROPS = [
      "font-size",
      "line-height",
      "letter-spacing",
      "font-style",
      "font-weight",
      "font-synthesis-style",
      "text-indent",
      "padding-left",
      "overflow-x",
      "text-rendering",
      "font-kerning",
      "font-variant-ligatures",
    ];
    const styles = (target: Locator) =>
      target.evaluate((bubble, props) => {
        const style = getComputedStyle(bubble);
        return Object.fromEntries(props.map((p) => [p, style.getPropertyValue(p)]));
      }, PROPS);
    const grey = (png: Buffer, width: number, height: number) =>
      sharp(png).resize(width, height, { fit: "fill" }).greyscale().raw().toBuffer();
    const results: Record<string, unknown> = {};
    for (let i = 0; i < 3; i += 1) {
      const ours = reader.locator(".say").nth(i);
      const theirs = original.locator("#page-1 .say").nth(i);
      const [a, b] = [await box(ours), await box(theirs)];
      const [ourStyles, theirStyles] = [await styles(ours), await styles(theirs)];
      const changed = PROPS.filter((p) => ourStyles[p] !== theirStyles[p]);
      const width = Math.round(b.width);
      const height = Math.round(b.height);
      const [mine, file] = await Promise.all([
        grey(await ours.screenshot(), width, height),
        grey(await theirs.screenshot(), width, height),
      ]);
      let all = 0;
      let left = 0;
      let leftCount = 0;
      const edge = Math.max(4, Math.round(width * 0.15));
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const d = Math.abs(mine[y * width + x]! - file[y * width + x]!);
          all += d;
          if (x < edge) {
            left += d;
            leftCount += 1;
          }
        }
      }
      const bubble = {
        size: { reader: [a.width, a.height], original: [b.width, b.height] },
        meanDifference: Number((all / (width * height) / 255).toFixed(4)),
        leftEdgeDifference: Number((left / leftCount / 255).toFixed(4)),
        styleDifferences: changed.map(
          (p) => `${p}: reader ${ourStyles[p]}, original ${theirStyles[p]}`,
        ),
      };
      results[`bubble ${i + 1}`] = bubble;
      expect.soft(Math.abs(a.width - b.width), `bubble ${i + 1} width`).toBeLessThanOrEqual(1);
      expect.soft(bubble.leftEdgeDifference, `bubble ${i + 1}: left edge`).toBeLessThan(0.05);
      expect.soft(bubble.meanDifference, `bubble ${i + 1}`).toBeLessThan(0.05);
    }
    // The grey band behind the page number and the page's surround come from the file: the
    // reader's default canvas (white, as a browser shows a file without colours) is overridden.
    const band = async (scope: Locator, number: Locator) => ({
      surround: await scope.evaluate((element) => getComputedStyle(element).backgroundColor),
      number: await number.evaluate((element) => getComputedStyle(element).backgroundColor),
    });
    const ours = await band(reader.getByTestId("manga-page"), reader.locator(".pg-num").first());
    const theirs = await band(original.locator("body"), original.locator("#page-1 .pg-num"));
    results.band = { reader: ours, original: theirs };
    expect(ours).toEqual(theirs);
    expect(ours.number).toBe("rgb(187, 187, 187)");
    record(
      testInfo,
      "P7-5 Batch C check: bubbles and the page-number band, reader vs original",
      results,
    );
    await original.close();
    await context.close();
  });
});

/* ── Author Studio ─────────────────────────────────────────────────────────────────────── */

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE, viewport: DESKTOP });

  test("the Author Studio preview reads long pages the same way", async ({ page }) => {
    await page.goto(`/admin/works/${work.id}/chapters/${chapters["tall-a"]}/preview#p-1`);
    const reader = page.getByTestId("manga-reader");
    await ready(reader);
    await arrowsReachable(page, reader, "preview");
    await reader.getByTestId("turn-next").scrollIntoViewIfNeeded();
    await reader.getByTestId("turn-next").click();
    await expectTurned(page, reader, "Page 2 of 3", "preview: button after the page");
    // No next chapter in the preview: the last page's button is simply unavailable.
    await page.keyboard.press("End");
    await expectTurned(page, reader, "Page 3 of 3", "preview: End");
    await expect(reader.getByTestId("turn-next")).toBeDisabled();
    await expect(reader.getByTestId("turn-chapter")).toHaveCount(0);
  });
});
