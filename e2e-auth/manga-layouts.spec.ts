import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Locator,
  type Page,
} from "@playwright/test";
import {
  imagePage,
  pdfPage,
  placeholderPdf,
  servePlaceholders,
  treePage,
} from "../tests/support/reader-fixtures";
import { ANSWERED } from "./answered";
import { env, quote, sql } from "./support";

/**
 * Phase 7 P7-6 A (owner, 2026-12-25): the reader's layouts, its place and when a chapter is
 * finished, with fabricated placeholder pages of every shape.
 *
 * - Phones open image and HTML manga in the scroll layout, everything else one page at a time; a
 *   layout or theme the reader chose wins, in every chapter of the manga.
 * - A chapter is finished when the bottom of its last page has been on screen: tall, short and
 *   single pages, every layout, zoomed and in full screen. Not from opening it.
 * - The place: a fast scroll never stops the reader, reopening does not move it, late pages and
 *   turning the phone keep it. The next chapter opens at its top.
 * - The page number while scrolling, and the controls it brings.
 * - PDF pages: never missing while zooming, only the near ones drawn, the next one ready.
 * - A protected manga: the same, under the private page's strict script policy.
 */

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const run = Date.now();
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 720 };
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PDF = placeholderPdf(12);

const range = <T>(count: number, make: (n: number) => T) =>
  Array.from({ length: count }, (_, i) => make(i + 1));
const CHAPTERS = {
  normal: range(6, (n) => imagePage(n, 800, 1200)),
  // The last page is shorter than half a screen, so it never reaches the middle of it.
  short: [imagePage(1, 800, 1200), imagePage(2, 800, 1200), imagePage(3, 800, 300)],
  tall: [imagePage(1, 800, 1200), imagePage(2, 800, 4000)],
  one: [imagePage(1, 800, 800)],
  "one-tall": [imagePage(1, 800, 4000)],
  many: range(160, (n) => imagePage(n, 800, 400)),
  html: range(12, (n) => treePage(n, 1000 + (n % 3) * 700)),
  pdf: range(12, pdfPage),
};
type Chapter = keyof typeof CHAPTERS;

const manga = { id: "", slug: `e2e-layouts-${run}`, title: `Placeholder layouts manga ${run}` };
const locked = { id: "", slug: `e2e-layouts-key-${run}`, title: `Placeholder locked manga ${run}` };

function insertManga(item: typeof manga, access: "public" | "protected", chapters: Chapter[]) {
  item.id = sql(
    `with w as (insert into public.works (kind, status, slug, lang, title, excerpt, published_doc, published_version, published_at, access_level)
                values ('manga', 'published', ${quote(item.slug)}, 'en', ${quote(item.title)}, 'Placeholder description (fabricated).',
                        '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb, 1, now() - interval '3 seconds', ${quote(access)})
                returning id),
          d as (insert into public.work_drafts (work_id, title) select id, ${quote(item.title)} from w)
     select id from w`,
  );
  for (const [i, slug] of chapters.entries()) {
    const doc = JSON.stringify({ type: "manga", pages: CHAPTERS[slug], media: [] });
    sql(
      `insert into public.work_sections (work_id, position, slug, status, title, published_manga_doc, published_at)
       values (${quote(item.id)}, ${i + 1}, ${quote(slug)}, 'published', ${quote(`Placeholder chapter ${slug}`)}, ${quote(doc)}::jsonb, now())`,
    );
  }
}

test.beforeAll(() => {
  insertManga(manga, "public", Object.keys(CHAPTERS) as Chapter[]);
  insertManga(locked, "protected", ["normal", "html", "pdf"]);
});
test.afterAll(() => {
  if (locked.id) sql(`delete from private.work_access_grants where work_id = ${quote(locked.id)}`);
  for (const item of [manga, locked]) {
    if (item.id) sql(`delete from public.works where id = ${quote(item.id)}`);
  }
});

const address = (chapter: Chapter, locale = "en") => `/${locale}/works/${manga.slug}/${chapter}`;
const reader = (page: Page) => page.getByTestId("manga-reader").filter({ visible: true });
const number = (page: Page) => page.getByTestId("reader-position").filter({ visible: true });

async function visitor(
  browser: Browser,
  options: BrowserContextOptions = {},
  serve: { delay?: number } = {},
) {
  const context = await browser.newContext({
    storageState: ANSWERED,
    viewport: PHONE,
    ...options,
  });
  await servePlaceholders(context, { pdf: PDF, ...serve });
  // Each time the reader says that the chapter was read to its end.
  await context.addInitScript(() => {
    const seen = window as unknown as { ends: number };
    seen.ends = 0;
    document.addEventListener("readingend", () => (seen.ends += 1));
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const open = async (path: string) => {
    await page.goto(path);
    await started(page);
  };
  return { context, page, open, errors };
}

async function started(page: Page) {
  await expect(reader(page)).toHaveAttribute("data-ready", "", { timeout: 15_000 });
  await expect(reader(page).getByTestId("reader-pages")).toHaveAttribute("data-measured", "");
}

/** Past the moment the layout needs to settle, and the browser's own check after it. */
const settle = (page: Page) => page.waitForTimeout(600);
const scrollBy = (page: Page, y: number) => page.evaluate((top) => window.scrollBy(0, top), y);
const top = (page: Page, n: number) =>
  reader(page)
    .locator("[data-reader-page]")
    .nth(n - 1)
    .evaluate((e) => e.getBoundingClientRect().top);
const showEnd = (page: Page) =>
  reader(page)
    .getByTestId("reader-end")
    .evaluate((e) =>
      window.scrollBy(0, e.getBoundingClientRect().bottom - window.innerHeight + 24),
    );
const ends = (page: Page) => page.evaluate(() => (window as unknown as { ends: number }).ends);
const finished = async (page: Page, label: string) => {
  await expect(reader(page), label).toHaveAttribute("data-finished", "");
  await expect.poll(() => ends(page), { message: `${label}: told once` }).toBe(1);
};
const unfinished = async (page: Page, label: string) => {
  await settle(page);
  await expect(reader(page), label).not.toHaveAttribute("data-finished", "");
  expect(await ends(page), label).toBe(0);
};

test("the layout a chapter opens in: by device and kind, until the reader chooses", async ({
  browser,
  browserName,
}) => {
  for (const [viewport, chapter, mode] of [
    [PHONE, "normal", "vertical"],
    [PHONE, "html", "vertical"],
    [PHONE, "pdf", "single"],
    [{ width: 768, height: 1024 }, "normal", "single"],
    [{ width: 1024, height: 768 }, "html", "single"],
    [DESKTOP, "normal", "single"],
  ] as const) {
    const { context, page, open } = await visitor(browser, { viewport });
    await open(address(chapter));
    const label = `${viewport.width} px, ${chapter}`;
    await expect(reader(page), label).toHaveAttribute("data-mode", mode);
    // Opened, not chosen: nothing is kept as a choice.
    expect(
      await page.evaluate(() => Object.keys(localStorage).some((k) => k.includes("settings"))),
      label,
    ).toBe(false);
    await context.close();
  }
  if (browserName !== "firefox") {
    // A phone on its side (Playwright's Firefox has no phone mode).
    const { context, page, open } = await visitor(browser, {
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
    });
    await open(address("normal"));
    await expect(reader(page)).toHaveAttribute("data-mode", "vertical");
    await context.close();
  }

  // Chosen on a phone: the same in the other chapters, by link and by address.
  const { context, page, open } = await visitor(browser);
  await open(address("normal"));
  await reader(page).getByTestId("reader-options-toggle").click();
  await reader(page).getByLabel("Layout").selectOption("single");
  await reader(page).getByLabel("Theme").selectOption("dark");
  await reader(page).getByLabel("Page", { exact: true }).selectOption({ label: "6" });
  await reader(page).getByTestId("turn-chapter").click();
  await expect(page).toHaveURL(/\/short#p-1$/);
  for (const next of [null, "tall"] as const) {
    if (next) await open(address(next));
    await started(page);
    await expect(reader(page)).toHaveAttribute("data-mode", "single");
    await expect(reader(page)).toHaveAttribute("data-theme", "dark");
  }
  await context.close();

  // Kept from before P7-6 A, with the chapter: a chosen theme, and the place.
  const older = await visitor(browser);
  await older.context.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key!)) localStorage.setItem(key!, value!);
    },
    [`manga:${manga.id}:normal`, JSON.stringify({ mode: "single", theme: "dark", page: 2 })],
  );
  await older.open(address("normal"));
  await expect(reader(older.page)).toHaveAttribute("data-theme", "dark");
  await expect(reader(older.page).getByTestId("page-counter")).toHaveText("Page 3 of 6");
  await older.context.close();
});

test("finished: when the bottom of the last page has been on screen, and not before", async ({
  browser,
}) => {
  {
    const { context, page, open } = await visitor(browser);
    await open(address("tall"));
    await scrollBy(page, (await top(page, 2)) - PHONE.height / 3);
    await expect(reader(page).getByTestId("page-counter")).toHaveText("Page 2 of 2");
    await unfinished(page, "scroll: the last page only begun");
    await showEnd(page);
    await finished(page, "scroll: its bottom");
    await context.close();
  }
  {
    const { context, page, open } = await visitor(browser);
    await open(address("one-tall"));
    await unfinished(page, "one tall page: only opened");
    await showEnd(page);
    await finished(page, "one tall page: its bottom");
    await context.close();
  }
  {
    // A page that fits entirely counts where it opens.
    const { context, page, open } = await visitor(browser);
    await open(address("one"));
    await finished(page, "one page, in view from the start");
    await context.close();
  }
  {
    // One page at a time, zoomed: the last page's bottom is below the screen.
    const { context, page, open } = await visitor(browser, { viewport: DESKTOP });
    await open(`${address("normal")}#p-5`);
    for (let i = 0; i < 3; i += 1) {
      await reader(page).getByRole("button", { name: "Zoom in" }).click();
    }
    await reader(page).getByLabel("Page", { exact: true }).selectOption({ label: "6" });
    await unfinished(page, "zoomed: the last page's top");
    await showEnd(page);
    await finished(page, "zoomed: its bottom");
    // Read again from the start: unfinished, and finished once more at the end.
    await reader(page).getByLabel("Page", { exact: true }).selectOption({ label: "1" });
    await expect(reader(page)).not.toHaveAttribute("data-finished", "");
    await context.close();
  }
  {
    // Two pages: both must be there.
    const { context, page, open } = await visitor(browser, { viewport: DESKTOP });
    await open(address("normal"));
    await reader(page).getByLabel("Layout").selectOption("spread");
    await reader(page).getByLabel("Page", { exact: true }).selectOption({ label: "3" });
    await unfinished(page, "two pages: pages 3 and 4");
    await reader(page).getByLabel("Page", { exact: true }).selectOption({ label: "5" });
    // The turn first shows the top of the new pages.
    await expect(reader(page).getByTestId("page-counter")).toHaveText("Pages 5–6 of 6");
    await settle(page);
    await showEnd(page);
    await finished(page, "two pages: the last pair");
    await context.close();
  }
  {
    // Full screen, where the reader itself scrolls, with a last page that never reaches the
    // middle of the screen.
    const { context, page, open } = await visitor(browser);
    await context.addInitScript(() => {
      Object.defineProperty(Element.prototype, "requestFullscreen", { value: undefined });
    });
    await open(address("short"));
    await reader(page).getByTestId("reader-options-toggle").click();
    await reader(page).getByRole("button", { name: "Full screen" }).click();
    await expect(reader(page)).toHaveAttribute("data-expanded", "window");
    await unfinished(page, "full screen: page 1");
    await reader(page).evaluate((e) => (e.scrollTop = e.scrollHeight));
    await finished(page, "full screen: the very end");
    await expect(reader(page).getByTestId("page-counter")).toHaveText("Page 3 of 3");
    await context.close();
  }
  {
    // A page that has not arrived is not read, even with its empty box on screen.
    const { context, page } = await visitor(browser);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await context.route(/\/media\/00000000-0000-4000-8000-000008000800$/, async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto(address("one"), { waitUntil: "commit" });
    await started(page);
    await unfinished(page, "the page has not arrived");
    release();
    await finished(page, "the page has arrived");
    await context.close();
  }
});

test("the place: fast scrolling, reopening, late pages and turning the phone keep it", async ({
  browser,
}) => {
  {
    // Safari allows 100 address changes in 10 seconds; the reader stopped there before P7-6 A.
    const { context, page, open, errors } = await visitor(browser);
    await open(address("many"));
    const changes = await page.evaluate(async () => {
      let count = 0;
      const real = history.replaceState;
      history.replaceState = function (...args) {
        count += 1;
        return real.apply(this, args);
      };
      while (window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 5) {
        window.scrollBy(0, 220);
        await new Promise((resolve) => setTimeout(resolve, 16));
        if (count > 100) break;
      }
      return count;
    });
    expect(changes).toBeLessThan(40);
    await expect(page).toHaveURL(/#p-160$/);
    expect(errors).toEqual([]);
    await context.close();
  }
  {
    // Reopened without scrolling: always the same page (it moved on by one each time).
    const { context, page, open } = await visitor(browser);
    await open(`${address("many")}#p-9`);
    await expect.poll(() => top(page, 9)).toBeLessThan(100);
    for (let i = 0; i < 3; i += 1) {
      await page.goto("about:blank");
      await open(address("many"));
      await settle(page);
      await expect(page).toHaveURL(/#p-9$/);
      await expect(reader(page).getByLabel("Page", { exact: true })).toHaveValue("8");
    }
    await context.close();
  }
  {
    // Imported pages arrive late, above and below: the page asked for stays where it is, and
    // nothing jumps on the way back up.
    const { context, page, open } = await visitor(browser, {}, { delay: 300 });
    await open(`${address("html")}#p-8`);
    await expect(reader(page).getByTestId("manga-page").nth(1)).toBeVisible();
    const seen: number[] = [];
    for (let i = 0; i < 8; i += 1) {
      await page.waitForTimeout(200);
      seen.push(await top(page, 8));
    }
    expect(Math.max(...seen) - Math.min(...seen), seen.join()).toBeLessThanOrEqual(2);
    const jumps = await reader(page).evaluate(async (element) => {
      const pages = [...element.querySelectorAll("[data-reader-page]")];
      const found: number[] = [];
      for (let i = 0; i < 20; i += 1) {
        const current = pages.find(
          (e) => e.getBoundingClientRect().bottom > window.innerHeight / 2,
        )!;
        const [from, at] = [window.scrollY, current.getBoundingClientRect().top];
        window.scrollBy(0, -200);
        await new Promise((resolve) => setTimeout(resolve, 150));
        const moved = current.getBoundingClientRect().top - at;
        if (from > 200 && Math.abs(moved - 200) > 3) found.push(Math.round(moved - 200));
      }
      return found;
    });
    expect(jumps).toEqual([]);
    await context.close();
  }
  {
    const { context, page, open } = await visitor(browser);
    await open(address("normal"));
    await scrollBy(page, (await top(page, 4)) - 100);
    await expect(page).toHaveURL(/#p-4$/);
    for (const viewport of [{ width: 844, height: 390 }, PHONE]) {
      await page.setViewportSize(viewport);
      await settle(page);
      await expect(page).toHaveURL(/#p-4$/);
    }
    await context.close();
  }
});

test("the next chapter opens at its top, from the end of the one before", async ({ browser }) => {
  for (const viewport of [PHONE, DESKTOP]) {
    for (const way of ["turn-chapter", "chapter-nav"] as const) {
      const { context, page, open } = await visitor(browser, { viewport });
      const label = `${viewport.width} px, ${way}`;
      await open(address("normal"));
      await reader(page).getByLabel("Page", { exact: true }).selectOption({ label: "6" });
      const link =
        way === "turn-chapter"
          ? reader(page).getByTestId("turn-chapter")
          : page
              .getByRole("link", { name: /Next chapter/ })
              .filter({ visible: true })
              .last();
      await link.scrollIntoViewIfNeeded();
      await link.click();
      await expect(page).toHaveURL(/\/short#p-1$/);
      await started(page);
      await expect(reader(page).getByTestId("page-counter"), label).toHaveText("Page 1 of 3");
      await expect.poll(() => page.evaluate(() => window.scrollY), { message: label }).toBe(0);
      await settle(page);
      await expect(reader(page).getByTestId("page-counter"), label).toHaveText("Page 1 of 3");
      await expect(reader(page), label).not.toHaveAttribute("data-finished", "");
      await context.close();
    }
  }
});

test("the page number while scrolling, and the controls it brings", async ({ browser }) => {
  for (const [locale, colorScheme, text, name] of [
    ["en", "light", "3 / 6", "3 / 6, Reading options"],
    ["ne", "dark", "३ / ६", /^३ \/ ६, /],
  ] as const) {
    const { context, page, open } = await visitor(browser, {
      colorScheme,
      reducedMotion: locale === "ne" ? "reduce" : "no-preference",
    });
    await open(address("normal", locale));
    await expect(number(page)).toHaveCSS("opacity", "0");
    await scrollBy(page, (await top(page, 3)) + 100);
    await expect(number(page)).toHaveCSS("opacity", "1");
    await expect(number(page)).toHaveText(text);
    await expect(number(page)).toHaveAccessibleName(name);
    const at = await page.evaluate(() => window.scrollY);
    await number(page).click();
    // The controls come to the reader: on screen, focused, and the pages have not moved.
    const toolbar = reader(page).getByTestId("reader-toolbar");
    await expect(toolbar).toHaveAttribute("data-docked", "");
    await expect(number(page)).toHaveAttribute("aria-expanded", "true");
    await expect(reader(page).getByTestId("reader-options")).toBeVisible();
    expect((await toolbar.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    expect((await toolbar.boundingBox())!.y).toBeLessThan(60);
    expect(await page.evaluate(() => window.scrollY)).toBe(at);
    await expect(toolbar.locator("select").first()).toBeFocused();
    const scan = await new AxeBuilder({ page })
      .withTags(AXE_TAGS)
      .include("[data-testid=manga-reader]")
      .analyze();
    expect(scan.violations.map((v) => `${locale} ${v.id}`)).toEqual([]);
    // Escape puts them away; the keyboard is back where it was.
    await page.keyboard.press("Escape");
    await expect(toolbar).not.toHaveAttribute("data-docked", "");
    await expect(number(page)).toBeFocused();
    // The page selector, from there; a tap on the page gives it its room again.
    await page.keyboard.press("Enter");
    await toolbar.locator("select").first().selectOption({ index: 4 });
    await expect(page).toHaveURL(/#p-5$/);
    await reader(page)
      .getByTestId("reader-viewport")
      .click({ position: { x: 100, y: 2300 } });
    await expect(toolbar).not.toHaveAttribute("data-docked", "");
    // And it leaves the artwork alone after a moment.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.mouse.move(5, 5);
    await expect(number(page)).toHaveCSS("opacity", "0", { timeout: 6_000 });
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 640 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    }
    await context.close();
  }
});

test("PDF pages: there while zooming, the next one ready, only the near ones drawn", async ({
  browser,
}) => {
  const { context, page, open } = await visitor(browser, { viewport: DESKTOP });
  await open(address("pdf"));
  const sheet = reader(page).getByTestId("manga-pdf-page");
  await expect(sheet).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
  // Three quick zoom steps: the page never disappears while the sharper drawing is made.
  const zoomed = await reader(page).evaluate(async (element) => {
    const small = document.createElement("canvas");
    [small.width, small.height] = [60, 85];
    const context2d = small.getContext("2d", { willReadFrequently: true })!;
    const ink = () => {
      const canvas = element.querySelector("canvas")!;
      if (!canvas.width) return 0;
      context2d.fillStyle = "#fff";
      context2d.fillRect(0, 0, 60, 85);
      context2d.drawImage(canvas, 0, 0, 60, 85);
      const { data } = context2d.getImageData(0, 0, 60, 85);
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i]! < 245) dark += 1;
      return dark;
    };
    const full = ink();
    const from = element.querySelector("canvas")!.width;
    const step = () =>
      element.querySelector<HTMLElement>("[data-testid=reader-toolbar] [aria-label='Zoom in']")!;
    let least = full;
    step().click();
    const start = performance.now();
    let steps = 1;
    while (performance.now() - start < 2_500) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      least = Math.min(least, ink());
      if (steps < 3 && performance.now() - start > steps * 80) {
        step().click();
        steps += 1;
      }
    }
    return { full, least, from, to: element.querySelector("canvas")!.width };
  });
  expect(zoomed.full).toBeGreaterThan(200);
  expect(zoomed.least, JSON.stringify(zoomed)).toBeGreaterThan(zoomed.full * 0.6);
  expect(zoomed.to / zoomed.from).toBeCloseTo(2, 1);
  await reader(page).getByTestId("zoom-level").click();

  // Turning on: the page, whole and at its size, with nothing moving.
  for (let n = 2; n <= 4; n += 1) {
    await page.waitForTimeout(500);
    await reader(page).getByTestId("turn-next").click();
    await expect(reader(page).getByTestId("page-counter")).toHaveText(`Page ${n} of 12`);
    await expect(sheet).toHaveAttribute("data-state", "ready");
    const box = (await sheet.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(420 / 595, 2);
  }

  // Scroll: every page has its place; only the near ones are drawn, all the way down.
  await reader(page).getByLabel("Layout").selectOption("vertical");
  await expect(sheet).toHaveCount(12);
  const drawn = () =>
    sheet.evaluateAll(
      (pages) =>
        pages.filter((e) => e.querySelector("canvas")!.width > 0 && e.dataset.state === "ready")
          .length,
    );
  await expect.poll(drawn).toBeGreaterThan(0);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (const n of [1, 6, 12]) {
    await reader(page)
      .getByLabel("Page", { exact: true })
      .selectOption({ label: String(n) });
    await expect(sheet.nth(n - 1)).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
    expect(await drawn(), `page ${n}`).toBeLessThanOrEqual(6);
  }
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
  await context.close();
});

/**
 * A finger's swipe through the browser's own touch input, on the page itself: a private page has
 * wider margins than a public one, and the arrows stand beside the page.
 */
async function swipe(
  context: BrowserContext,
  page: Page,
  area: Locator,
  towards: "left" | "right",
) {
  const box = (await area.boundingBox())!;
  const y = Math.min(box.y + box.height / 2, page.viewportSize()!.height - 60);
  const [from, to] = towards === "left" ? [0.9, 0.1] : [0.1, 0.9];
  const x = (part: number) => box.x + box.width * part;
  const touch = await context.newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
    touch.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: at === undefined ? [] : [{ x: at, y }],
    });
  await send("touchStart", x(from));
  for (let step = 1; step <= 10; step += 1)
    await send("touchMove", x(from + ((to - from) * step) / 10));
  await send("touchEnd");
  await touch.detach();
}

test("a page that cannot be loaded says so, and Try again brings it: pictures, vector pages, PDF", async ({
  browser,
}) => {
  const { context, page, open, errors } = await visitor(browser, { viewport: DESKTOP });
  let connected = false;
  await page.route(/\/media\/[0-9a-f-]{36}/, (route) =>
    connected ? route.fallback() : route.abort(),
  );
  for (const chapter of ["normal", "html", "pdf"] as const) {
    connected = false;
    await open(address(chapter));
    const failed = reader(page).getByTestId("page-failed").first();
    await expect(failed.getByRole("alert")).toHaveText("This page could not be shown.");
    connected = true;
    await failed.getByRole("button", { name: "Try again" }).click();
    await expect(reader(page).getByTestId("page-failed")).toHaveCount(0);
    if (chapter === "normal") {
      const picture = reader(page).getByTestId("manga-image-page").first();
      await expect
        .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
    } else if (chapter === "pdf") {
      await expect(reader(page).getByTestId("manga-pdf-page").first()).toHaveAttribute(
        "data-state",
        "ready",
      );
    } else {
      await expect(reader(page).getByTestId("manga-page").first()).toBeVisible();
    }
  }
  expect(errors).toEqual([]);
  await context.close();
});

test("a protected manga opens the same way, under the private page's script policy", async ({
  browser,
}) => {
  const email = quote(env("E2E_READER_EMAIL"));
  const saved = sql(
    `select s.preferred_locale from public.profile_settings s
     join auth.users u on u.id = s.user_id where u.email = ${email}`,
  );
  sql(
    `insert into private.work_access_keys (work_id, key_hash, key_version)
     values (${quote(locked.id)}, extensions.crypt('placeholder-test-key', extensions.gen_salt('bf', 6)), 1)
     on conflict (work_id) do update set key_version = 1`,
  );
  sql(
    `insert into private.work_access_grants (user_id, work_id, key_version)
     select id, ${quote(locked.id)}, 1 from auth.users where email = ${email}`,
  );
  const { context, page, open } = await visitor(browser, { hasTouch: true });
  const refused: string[] = [];
  page.on("console", (message) => {
    if (/content.security.policy/i.test(message.text())) refused.push(message.text());
  });
  const path = `/${saved}/account/read/${locked.slug}`;
  // Signed in on a page of its own (the same session): `page` shows the reader's pages only, so
  // every refusal reported on it is theirs. On one shared page a late report from the page after
  // sign-in was counted against the manga (OI-S10); nothing is cleared or ignored any more.
  const entry = await context.newPage();
  await entry.goto(path);
  const form = entry.locator("form[data-ready]");
  await form.locator('input[name="email"]').fill(env("E2E_READER_EMAIL"));
  await form.locator('input[name="password"]').fill(env("E2E_READER_PASSWORD"));
  await form.locator('button[type="submit"]').click();
  await expect(entry).toHaveURL(new RegExp(`${path}$`));
  await entry.close();
  for (const chapter of ["normal", "html"] as const) {
    await open(`${path}/${chapter}`);
    await expect(reader(page)).toHaveAttribute("data-mode", "vertical");
    // Decided before the first paint: the private page's policy let that script run, and refused
    // no style of the reader's either.
    await expect(page.locator("html")).toHaveAttribute("data-reader-layout", "vertical");
    expect(refused).toEqual([]);
  }

  // One page at a time: a finger's swipe turns the page here too, in a manga and in a PDF. (The
  // browser takes the gesture for itself where the touch rule is missing; a mouse, as in the
  // other tests, never shows that.)
  await open(`${path}/normal`);
  await reader(page).getByTestId("reader-options-toggle").click();
  await reader(page).locator('select[id$="-layout"]').selectOption("single");
  await expect(reader(page)).toHaveAttribute("data-mode", "single");
  for (const chapter of ["normal", "pdf"] as const) {
    await open(`${path}/${chapter}`);
    await expect(reader(page)).toHaveAttribute("data-mode", "single");
    const area = reader(page).getByTestId("reader-viewport");
    await expect(area).toHaveCSS("touch-action", "pan-y");
    expect(refused).toEqual([]);
    if (browser.browserType().name() !== "chromium") continue; // the only one with touch input here
    const counter = reader(page).getByTestId("page-counter");
    await expect(counter).toHaveText(/ (1|१) /);
    await swipe(context, page, area, "left");
    await expect(counter).toHaveText(/ (2|२) /);
    await swipe(context, page, area, "right");
    await expect(counter).toHaveText(/ (1|१) /);
  }

  // Before the reader's code has arrived the page already has its size: it is held back here.
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route(/\/_next\/static\/.*\.js/, () => {});
  await page.goto(`${path}/normal`, { waitUntil: "commit" });
  const first = reader(page).locator("[data-reader-page]").first();
  await expect(reader(page)).not.toHaveAttribute("data-ready", "");
  await expect
    .poll(async () => (await first.boundingBox())?.width ?? 0)
    .toBeCloseTo((720 - 96) * (800 / 1200), 0);
  expect(refused).toEqual([]);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await context.close();
});
