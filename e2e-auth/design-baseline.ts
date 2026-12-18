import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";
import { describeMeasure, measure } from "../e2e/support/performance";

/**
 * Phase 7 P7-0 (current-site baseline) and P7-1 (specimens): screenshots, accessibility and
 * responsiveness records for the owner's design review. CI only (design-review.yml), on the
 * local stack, with fabricated works. Everything here is a no-op unless DESIGN_BASELINE=1, so
 * the regular suites are unchanged. Findings are recorded, never asserted: the baseline
 * documents the site as it is.
 */
export const BASELINE = process.env.DESIGN_BASELINE === "1";
export const ROOT = "test-results/design-review";
const REPORT = `${ROOT}/report.jsonl`;
export const WIDTHS = [390, 820, 1440, 3440] as const;

type StorageState = BrowserContextOptions["storageState"];
type Theme = "light" | "dark";

export type ShotRecord = {
  /** Fixed capture order when captures run side by side (the report sorts by it). */
  seq?: number;
  kind: "baseline" | "specimen";
  name: string;
  url: string;
  locale: string;
  theme: Theme;
  status: number | null;
  overflowAt: number[];
  axe: string[];
  fontKb: number;
  fontFiles: number;
  error?: string;
};

function record(
  entry:
    | ShotRecord
    | { kind: "measure"; name: string; line: string }
    | { kind: "expect"; name: string; count: number },
) {
  mkdirSync(ROOT, { recursive: true });
  appendFileSync(REPORT, `${JSON.stringify(entry)}\n`);
}

/** The number of page states a capture set must contain (checked by the report). */
export function recordExpected(name: "baseline" | "specimen", count: number) {
  record({ kind: "expect", name, count });
}

/** Loads lazy content, waits for streamed listings and fonts. */
async function settle(page: Page) {
  await page
    .getByTestId("catalogue-loading")
    .first()
    .waitFor({ state: "detached", timeout: 15_000 })
    .catch(() => undefined);
  await page.evaluate(async () => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((resolve) => setTimeout(resolve, 250));
    window.scrollTo(0, 0);
    await document.fonts.ready;
  });
  await page.waitForTimeout(150);
}

/** One URL in one theme: a full-page JPEG at each width, overflow at 320 px too, axe at 1440. */
export async function shootUrl(
  browser: Browser,
  options: {
    kind: "baseline" | "specimen";
    name: string;
    url: string;
    locale: string;
    theme: Theme;
    storageState?: StorageState;
    widths?: readonly number[];
    /** Position in a fixed capture order, for captures that run side by side. */
    seq?: number;
    /** A `<details>` to open before the pictures (e.g. "Show all comments"). */
    open?: string;
  },
) {
  const { kind, name, url, locale, theme } = options;
  const context = await browser.newContext({
    colorScheme: theme,
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 900 },
    storageState: options.storageState ?? { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  const entry: ShotRecord = {
    ...(options.seq === undefined ? {} : { seq: options.seq }),
    kind,
    name,
    url,
    locale,
    theme,
    status: null,
    overflowAt: [],
    axe: [],
    fontKb: 0,
    fontFiles: 0,
  };
  try {
    const response = await page.goto(url, { waitUntil: "load" });
    entry.status = response?.status() ?? null;
    if (options.open) {
      await page
        .locator(options.open)
        .first()
        .evaluate((element) => ((element as HTMLDetailsElement).open = true));
    }
    await settle(page);
    const fonts = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((r) => /\.woff2(\?|$)/.test(r.name))
        .map((r) => (r as PerformanceResourceTiming).encodedBodySize),
    );
    entry.fontFiles = fonts.length;
    entry.fontKb = Math.round(fonts.reduce((a, b) => a + b, 0) / 1024);
    for (const width of [320, ...(options.widths ?? WIDTHS)]) {
      await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
      await settle(page);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      if (over > 1) entry.overflowAt.push(width);
      if (width === 320) continue;
      const path = `${ROOT}/${kind}/${name}/${locale}-${theme}-${width}.jpg`;
      mkdirSync(dirname(path), { recursive: true });
      await page.screenshot({ path, fullPage: true, type: "jpeg", quality: 82 });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    // OI-S3 (owner-authorised test-only fix, 2026-12-18): axe runs on the settled page, as every
    // picture above does. Straight after this resize the manga reader still shows the pages it
    // measured at 3440 px for a frame or two (about 2000 px of passing sideways overflow), which
    // axe caught or missed by timing alone. The rule and the assertions are unchanged.
    await settle(page);
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    // Rule, count and up to three CSS selectors (never the page text), so findings can be located.
    entry.axe = axe.violations.map(
      (v) =>
        `${v.id}: ${v.nodes.length} (${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(" > "))
          .join(", ")})`,
    );
  } catch (error) {
    entry.error = error instanceof Error ? error.message.split("\n")[0] : String(error);
  } finally {
    record(entry);
    await context.close();
  }
}

/**
 * P7-0: a page of the current site in both interface languages (when the path is localised)
 * and both themes, at every width. Optionally one lab measurement (mobile, Slow 4G, 4x CPU).
 */
export async function captureBaseline(
  browser: Browser,
  name: string,
  path: string,
  options: { storageState?: StorageState; measure?: boolean; open?: string } = {},
) {
  if (!BASELINE) return;
  test.info().setTimeout(test.info().timeout + 300_000);
  const localised = /^\/(en|ne)(\/|$|\?)/.test(path);
  const paths = localised
    ? [path.replace(/^\/(en|ne)/, "/ne"), path.replace(/^\/(en|ne)/, "/en")]
    : [path];
  for (const url of paths) {
    const locale = localised ? url.slice(1, 3) : "en";
    for (const theme of ["light", "dark"] as const) {
      await shootUrl(browser, {
        kind: "baseline",
        name,
        url,
        locale,
        theme,
        ...(options.storageState ? { storageState: options.storageState } : {}),
        ...(options.open ? { open: options.open } : {}),
      });
    }
  }
  if (options.measure) {
    const context = await browser.newContext({
      storageState: { cookies: [], origins: [] },
      viewport: { width: 412, height: 823 },
    });
    try {
      const result = await measure(await context.newPage(), path);
      record({ kind: "measure", name, line: describeMeasure(path, result) });
    } catch (error) {
      record({
        kind: "measure",
        name,
        line: `${path}: not measured (${String(error).split("\n")[0]})`,
      });
    } finally {
      await context.close();
    }
  }
}

/** Skips a capture-only test outside the design-review workflow. */
export function baselineOnly() {
  test.skip(
    !BASELINE,
    "Design review captures run only with DESIGN_BASELINE=1 (design-review.yml).",
  );
}

export { expect };
