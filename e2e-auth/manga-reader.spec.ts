import { existsSync, mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { tallManga } from "../tests/support/manga-fixtures";
import { createWork, quote, signInWithCode, sql } from "./support";

/**
 * P7-5 Batch C (owner, 2026-12-17): the manga reader with imported pages much taller than the
 * screen, against the LOCAL stack. The side arrows stay reachable along the whole page and never
 * cover it; every kind of page turn shows the top of the new page with the page counter, and
 * opening the reader or changing a setting does not move it; the reader's three themes with the
 * site light and dark; zoom from 50% to 400% scales the whole page evenly without reflow and
 * keeps the place in view; the page turns after the page and the next chapter on the last page;
 * phone and desktop, both directions, all three layouts; full screen and its backup; where a
 * chapter opens; the Author Studio preview. FABRICATED placeholder manga only.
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

/**
 * Phones open manga in the scroll layout since P7-6 A (manga-layouts.spec.ts). These tests are
 * about one page at a time, so their phone readers have chosen it, as a reader would; a later
 * choice in the test is kept.
 */
async function onePageAtATime(context: BrowserContext) {
  await context.addInitScript((key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ mode: "single" }));
  }, `manga-settings:${work.id}`);
}

/** Reads the last page to its bottom, which finishes the chapter (P7-6 A). */
async function readToTheEnd(page: Page) {
  const reader = liveReader(page);
  await page.keyboard.press("End");
  await expect(reader.getByTestId("page-counter")).toHaveText("Page 3 of 3");
  // Only the last page's top is on screen: not finished yet.
  await page.waitForTimeout(500);
  await expect(reader).not.toHaveAttribute("data-finished", "");
  await reader.getByTestId("reader-end").scrollIntoViewIfNeeded();
  await expect(reader).toHaveAttribute("data-finished", "");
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
  if (viewport === PHONE) await onePageAtATime(context);
  const page = await context.newPage();
  await page.goto(path);
  const reader = liveReader(page);
  await ready(reader);
  return { context, page, reader };
}

/**
 * The reader on screen. After a move to another chapter within the site, Next keeps the
 * previous page hidden in the document (for going back), with its own reader.
 */
const liveReader = (page: Page) => page.getByTestId("manga-reader").filter({ visible: true });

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
  await signInWithCode(page);
  await page.goto("/admin/works/new");
  work.id = await createWork(page, { ...work, kind: "manga", lang: "en" });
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
          // The page turns take the mixed link colour, which Chromium writes as color(srgb …):
          // read as the 0–255 colour it paints.
          const painted = (colour: string) => {
            const mixed = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(colour);
            return mixed
              ? `rgb(${mixed
                  .slice(1)
                  .map((part) => Math.round(Number(part) * 255))
                  .join(", ")})`
              : colour;
          };
          const select = element.querySelector("select")!;
          const turn = element.querySelector("[data-testid=turn-next]")!;
          const art = element.querySelector(".pg")!;
          const bubble = element.querySelector(".say")!;
          return {
            bg: style(element).backgroundColor,
            fg: style(element).color,
            select: style(select).color,
            turn: painted(style(turn).color),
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
      // The keyboard reaches it too: the focused scroll area pans with the arrow keys.
      await expect(scroller).toHaveAttribute("tabindex", "0");
      await expect(scroller).toHaveAccessibleName("Page 1 of 3");
      await scroller.evaluate((element) => {
        element.scrollLeft = 0;
        element.focus();
      });
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() => scroller.evaluate((element) => element.scrollLeft))
        .toBeGreaterThan(0);
      await expect(reader.getByTestId("page-counter")).toHaveText("Page 1 of 3");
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
    // The next chapter opens at its first page.
    await expect(page).toHaveURL(new RegExp(`/en/works/${work.slug}/tall-b#p-1$`));
    await expect(liveReader(page).getByTestId("page-counter")).toHaveText("Page 1 of 3");
    await ready(liveReader(page));
    await context.close();
    // The last chapter: no way on after its last page.
    const last = await visit(browser, `/en/works/${work.slug}/tall-b#p-3`, DESKTOP);
    await expect(last.reader.getByTestId("page-counter")).toHaveText("Page 3 of 3");
    await expect(last.reader.getByTestId("turn-next")).toBeDisabled();
    await expect(last.reader.getByTestId("turn-chapter")).toHaveCount(0);
    await last.context.close();
  });
});

/* ── Full screen and where a chapter opens (owner, 2026-12-17) ────────────────────────── */

/** How the browser answers a request for real full screen (set before the page loads). */
const FULLSCREEN_CASES = {
  real: null,
  refused: `Element.prototype.requestFullscreen = function () {
    return Promise.reject(new TypeError("refused (placeholder test)"));
  };`,
  "never answers": `Element.prototype.requestFullscreen = function () {
    return new Promise(() => {});
  };`,
  unsupported: `Object.defineProperty(Element.prototype, "requestFullscreen", {
    value: undefined, configurable: true, writable: true,
  });`,
  "starts late": `(() => {
    const real = Element.prototype.requestFullscreen;
    Element.prototype.requestFullscreen = function () {
      setTimeout(() => real.call(this).catch(() => {}), 1800);
      return new Promise(() => {});
    };
  })();`,
} as const;

test.describe("full screen and opening chapters", () => {
  const chapterA = () => `/en/works/${work.slug}/tall-a`;

  test("full screen: real where it starts; otherwise the reader fills the window", async ({
    browser,
  }) => {
    for (const [name, viewport] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ] as const) {
      for (const [answer, script] of Object.entries(FULLSCREEN_CASES)) {
        const label = `${name}, ${answer}`;
        const context = await browser.newContext({
          storageState: { cookies: [], origins: [] },
          viewport,
        });
        if (script) await context.addInitScript({ content: script });
        if (viewport === PHONE) await onePageAtATime(context);
        const page = await context.newPage();
        await page.goto(chapterA());
        const reader = liveReader(page);
        await ready(reader);
        // A page, a zoom and a theme to keep.
        await reader.getByTestId("turn-next").scrollIntoViewIfNeeded();
        await reader.getByTestId("turn-next").click();
        await expect(reader.getByTestId("page-counter")).toHaveText("Page 2 of 3");
        if (name === "phone") await reader.getByTestId("reader-options-toggle").click();
        await reader.getByRole("button", { name: "Zoom in" }).click();
        await reader.getByLabel("Theme").selectOption("dark");
        await unfocus(page);
        const open = reader.getByRole("button", { name: "Full screen" });
        // The button at the top of the screen, so the page is scrolled down a little.
        await open.evaluate((button) => button.scrollIntoView({ block: "start" }));
        const place = await scrollY(page);
        await open.click();
        const expected = answer === "real" || answer === "starts late" ? "fullscreen" : "window";
        if (answer === "starts late") {
          // The backup first, then real full screen replaces it: never both.
          await expect(reader, label).toHaveAttribute("data-expanded", "window");
        }
        await expect(reader, label).toHaveAttribute("data-expanded", expected, {
          timeout: 10_000,
        });
        const close = reader.getByRole("button", { name: "Exit full screen" });
        await expect(close, `${label}: the same button closes it`).toBeVisible();
        if (expected === "fullscreen") {
          expect(
            await page.evaluate(
              () => document.fullscreenElement?.getAttribute("data-testid") ?? null,
            ),
            label,
          ).toBe("manga-reader");
          await expect(reader, `${label}: not both`).not.toHaveClass(/reader-window/);
        } else {
          expect(await page.evaluate(() => document.fullscreenElement), label).toBeNull();
          // The reader fills the window; the page behind neither scrolls nor takes the focus.
          const filled = await box(reader);
          expect(Math.abs(filled.x) + Math.abs(filled.y), label).toBeLessThanOrEqual(1);
          expect(Math.abs(filled.width - viewport.width), label).toBeLessThanOrEqual(1);
          expect(Math.abs(filled.height - viewport.height), label).toBeLessThanOrEqual(1);
          await page.mouse.wheel(0, 400);
          expect(await scrollY(page), `${label}: the page behind stays`).toBe(place);
          expect(
            await page.evaluate(
              () => document.querySelector("footer")?.closest("[inert]") !== null,
            ),
            `${label}: the page behind is inert`,
          ).toBe(true);
          await expect(close, `${label}: focus stays on the button`).toBeFocused();
          const scan = await new AxeBuilder({ page })
            .withTags(AXE_TAGS)
            .include("[data-testid=manga-reader]")
            .exclude("[data-testid=manga-page]")
            .analyze();
          expect(scan.violations.map((v) => `${label} ${v.id}`)).toEqual([]);
        }
        // Page, zoom and theme kept.
        await expect(reader.getByTestId("page-counter"), label).toHaveText("Page 2 of 3");
        await expect(reader, label).toHaveAttribute("data-zoom", "1.25");
        await expect(reader, label).toHaveAttribute("data-theme", "dark");
        // Close: Escape (the backup, on desktop) or the same button.
        if (expected === "window" && name === "desktop") await page.keyboard.press("Escape");
        else await close.click();
        await expect(reader, label).not.toHaveAttribute("data-expanded", /.+/);
        await expect.poll(() => page.evaluate(() => document.fullscreenElement), label).toBeNull();
        await expect(open, `${label}: focus returns to the button`).toBeFocused();
        expect(await scrollY(page), `${label}: back at the same place`).toBe(place);
        expect(await page.evaluate(() => document.querySelectorAll("[inert]").length), label).toBe(
          0,
        );
        await expect(reader.getByTestId("page-counter"), label).toHaveText("Page 2 of 3");
        await context.close();
      }
    }
  });

  test("full screen: a late answer after closing never reopens; rapid taps; leaving the page", async ({
    browser,
  }) => {
    // The browser answers 1.8 s after the request: after the backup (1 s) has opened.
    const late = (answer: "grant" | "refuse") => `(() => {
      const real = Element.prototype.requestFullscreen;
      Element.prototype.requestFullscreen = function () {
        const element = this;
        return new Promise((resolve, reject) => setTimeout(() => {
          if (${JSON.stringify(answer)} === "grant") real.call(element).then(resolve, reject);
          else reject(new TypeError("refused late (placeholder test)"));
        }, 1800));
      };
    })();`;
    const open = async (script: string | null, path = chapterA()) => {
      const context = await browser.newContext({
        storageState: { cookies: [], origins: [] },
        viewport: DESKTOP,
      });
      if (script) await context.addInitScript({ content: script });
      const page = await context.newPage();
      await page.goto(path);
      const reader = liveReader(page);
      await ready(reader);
      return { context, page, reader };
    };
    const settled = async (page: Page, reader: Locator, label: string) => {
      await page.waitForTimeout(1500); // past the browser's late answer
      await expect
        .poll(() => page.evaluate(() => document.fullscreenElement), { message: label })
        .toBeNull();
      await expect(reader, label).not.toHaveAttribute("data-expanded", /.+/);
      expect(await page.evaluate(() => document.documentElement.style.overflow), label).toBe("");
    };
    for (const [answer, close] of [
      ["grant", "button"],
      ["refuse", "Escape"],
    ] as const) {
      const label = `late ${answer} after closing with ${close}`;
      const { context, page, reader } = await open(late(answer));
      await reader.getByRole("button", { name: "Full screen" }).click();
      await expect(reader, label).toHaveAttribute("data-expanded", "window");
      if (close === "button")
        await reader.getByRole("button", { name: "Exit full screen" }).click();
      else await page.keyboard.press("Escape");
      await settled(page, reader, label);
      await context.close();
    }
    // Rapid taps while waiting for the browser: nothing opens afterwards.
    {
      const { context, page, reader } = await open(late("grant"));
      const button = reader.getByRole("button", { name: /Full screen|Exit full screen/ });
      await button.click();
      await button.click();
      await button.click();
      await button.click();
      await settled(page, reader, "rapid taps");
      await context.close();
    }
    // Leaving the page while expanded (the way on after the last page), then Back: nothing is
    // left in full screen, locked or inert, and the reader is back to normal.
    for (const [kind, script] of [
      ["real", null],
      ["window", FULLSCREEN_CASES.refused],
    ] as const) {
      const label = `leaving the page from ${kind}`;
      const { context, page, reader } = await open(script, `${chapterA()}#p-3`);
      await reader.getByRole("button", { name: "Full screen" }).click();
      await expect(reader, label).toHaveAttribute(
        "data-expanded",
        kind === "real" ? "fullscreen" : "window",
      );
      await reader.getByTestId("turn-chapter").click();
      await expect(page, label).toHaveURL(/\/tall-b#p-1$/);
      await ready(liveReader(page));
      await expect
        .poll(() => page.evaluate(() => document.fullscreenElement), { message: label })
        .toBeNull();
      const clean = () =>
        page.evaluate(() => ({
          overflow: document.documentElement.style.overflow,
          inert: document.querySelectorAll("[inert]").length,
        }));
      expect(await clean(), label).toEqual({ overflow: "", inert: 0 });
      await page.goBack();
      await expect(page, label).toHaveURL(/\/tall-a/);
      await expect(liveReader(page), label).not.toHaveAttribute("data-expanded", /.+/);
      expect(await clean(), label).toEqual({ overflow: "", inert: 0 });
      await context.close();
    }
  });

  test("scroll layout: no jump on opening at page 1; leaving it shows the page", async ({
    browser,
  }) => {
    const { context, page, reader } = await visit(browser, `${chapterA()}#p-1`, DESKTOP);
    await reader.getByLabel("Layout").selectOption("vertical");
    await expect(reader.locator("[data-reader-page]")).toHaveCount(3);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.reload();
    await ready(liveReader(page));
    await expect(liveReader(page)).toHaveAttribute("data-mode", "vertical");
    await page.waitForTimeout(300); // past the reader's first frames
    expect(await scrollY(page), "opening the scroll layout at page 1").toBe(0);
    // Far down (page 3), then back to one page: the page shown is in view, not the footer.
    await liveReader(page).locator("[data-reader-page]").nth(2).scrollIntoViewIfNeeded();
    // (The page selector follows the page being read.)
    await expect(liveReader(page).getByLabel("Page", { exact: true })).toHaveValue("2");
    await liveReader(page).getByLabel("Layout").selectOption("single");
    await expect(liveReader(page).getByTestId("page-counter")).toHaveText("Page 3 of 3");
    const counter = await box(liveReader(page).getByTestId("page-counter"));
    expect(counter.y).toBeGreaterThanOrEqual(0);
    expect(counter.y).toBeLessThan(DESKTOP.height);
    await context.close();
  });

  test("chapters: neighbours and finished chapters open at page 1; unfinished keep the place", async ({
    browser,
  }) => {
    const { context, page, reader } = await visit(browser, chapterA(), DESKTOP);
    const counter = () => liveReader(page).getByTestId("page-counter");
    // Finish chapter 1, then chapter 2 through the way on after the last page.
    await readToTheEnd(page);
    await reader.getByTestId("turn-chapter").click();
    await expect(page).toHaveURL(new RegExp(`/tall-b#p-1$`));
    await expect(counter()).toHaveText("Page 1 of 3");
    await ready(liveReader(page));
    await readToTheEnd(page);
    // Chapter 1, already finished, through Previous chapter: page 1.
    await page.getByRole("link", { name: /Previous chapter/ }).click();
    await expect(page).toHaveURL(new RegExp(`/tall-a#p-1$`));
    await expect(counter()).toHaveText("Page 1 of 3");
    // Unfinished: chapter 1 left at page 2 keeps its place from the chapter list, from
    // Continue reading and after a refresh.
    await ready(liveReader(page));
    await page.keyboard.press("ArrowRight");
    await expect(counter()).toHaveText("Page 2 of 3");
    const workPage = `/en/works/${work.slug}`;
    await page.goto(workPage);
    await page.getByTestId("chapters").locator('a[href$="/tall-a"]').click();
    await expect(counter()).toHaveText("Page 2 of 3");
    await page.reload();
    await expect(counter()).toHaveText("Page 2 of 3");
    await page.goto(workPage);
    await expect(page.getByTestId("resume")).toBeVisible();
    await page.getByTestId("resume").getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/tall-a(#p-2)?$`));
    await expect(counter()).toHaveText("Page 2 of 3");
    // Finished: chapter 2 from the chapter list opens at page 1.
    await page.goto(workPage);
    await page.getByTestId("chapters").locator('a[href$="/tall-b"]').click();
    await expect(counter()).toHaveText("Page 1 of 3");
    // A direct link to a page still opens that page.
    await page.goto(`${chapterA()}#p-3`);
    await expect(counter()).toHaveText("Page 3 of 3");
    await context.close();
  });
});

/* ── Author Studio ─────────────────────────────────────────────────────────────────────── */

test.describe("with the admin session", () => {
  test.use({ storageState: STORAGE, viewport: DESKTOP });

  test("the Author Studio preview reads long pages the same way", async ({ page }) => {
    await page.goto(`/admin/works/${work.id}/chapters/${chapters["tall-a"]}/preview#p-1`);
    const reader = liveReader(page);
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
