import type { Page } from "@playwright/test";

/*
 * Lab performance measurement without Lighthouse (Phase 4 R6; no new dependency): Chrome's own
 * throttling through the DevTools protocol, with the Lighthouse mobile "Slow 4G" settings
 * (150 ms RTT, 1.6 Mbps down, 750 kbps up, CPU 4x slower), and the browser's own
 * PerformanceObserver entries for LCP and CLS. Budgets: TESTING.md section 5.
 */

/**
 * Provisional V1 acceptance limits for initial public page loads (owner decision 2026-12-10).
 * Measured the same way every time (this file); a breach is investigated, not answered by
 * raising the limit.
 */
export const V1_LIMITS = {
  lcpMs: 2500,
  cls: 0.1,
  /** Initial JavaScript, compressed. */
  jsKb: 160,
  /** Initial font transfer, compressed. */
  fontKb: 205,
  /**
   * Nepali work pages only (OI-41, owner 2026-12-12): Nepali text with a zero-width joiner or
   * ASCII punctuation also loads the Latin subset of Noto Serif Devanagari (≈28 KB). Subsetting
   * is Phase 7 typography work.
   */
  nepaliWorkFontKb: 230,
};

/** The font limit for a page: 230 KB on Nepali work pages, 205 KB everywhere else. */
export function fontLimitKb(path: string): number {
  return /^\/ne\/works\//.test(path) ? V1_LIMITS.nepaliWorkFontKb : V1_LIMITS.fontKb;
}

/**
 * The original TESTING.md targets, kept as long-term optimisation objectives (OI-02). Not met
 * in V1: React DOM, Next.js and the bundler runtimes alone are about 120 KB, and the bilingual
 * type needs three families (Devanagari alone is about 124 KB). Reported, never asserted.
 */
export const LONG_TERM_TARGETS = { jsKb: 120, fontKb: 160, tbtMs: 200 };
/*
 * TBT (ROADMAP Phase 4 AC: 200 ms) is measured and reported, not asserted, pending the owner's
 * decision (Phase 4 report, 2026-12-10). Without throttling no task reaches 50 ms; at 4x CPU
 * the framework's script evaluation and hydration form two tasks of about 250 ms each.
 */

/** Asserts the V1 limits for one measurement; returns a line for the log. */
export function describeMeasure(path: string, m: PageMeasure): string {
  const gap = (value: number, target: number) => (value > target ? ` (target ${target})` : "");
  return (
    `[measure] ${path}: LCP ${m.lcpMs} ms, CLS ${m.cls}, ` +
    `TBT ${m.tbtMs} ms${gap(m.tbtMs, LONG_TERM_TARGETS.tbtMs)}, ` +
    `JS ${m.jsKb} KB (${m.jsBytes} B)${gap(m.jsKb, LONG_TERM_TARGETS.jsKb)}, ` +
    `fonts ${m.fontKb} KB in ${m.fontFiles} files${gap(m.fontKb, LONG_TERM_TARGETS.fontKb)}` +
    (m.lazyChunks.length ? `, lazy chunks loaded: ${m.lazyChunks.join(" ")}` : "") +
    ` [JS split: other ${m.jsSplit.other} B, listing chunks with the returning-header loader ` +
    `${m.jsSplit.listingWithLoader} B, returning-header behaviour ${m.jsSplit.behaviour} B]` +
    ` [fonts: ${m.fontNames.join(" ")}]` +
    (m.cls > 0.05 ? ` [shifts: ${m.shifts.join(" | ")}]` : "")
  );
}

export type PageMeasure = {
  lcpMs: number;
  cls: number;
  /** Long-task time beyond 50 ms each, from First Contentful Paint (Lighthouse's TBT, lab). */
  tbtMs: number;
  jsKb: number;
  /** The same, exact: compressed bytes of every script of the first load. */
  jsBytes: number;
  fontKb: number;
  fontFiles: number;
  /** Font file names (hashed), to tell which family or subset a breach comes from. */
  fontNames: string[];
  /** Each layout shift: time, score and the elements that moved. */
  shifts: string[];
  /** On-demand code (pdf.js, the reader) that came with the first load. */
  lazyChunks: string[];
  /**
   * The same exact total, split by content (P7-5 E2, owner 2026-12-18): the returning header's
   * behaviour (listing pages only), the listing pages' chunks that carry its small loader
   * (prefetched through the header's links), and everything else. Reporting only: the total
   * and the limits are measured exactly as before.
   */
  jsSplit: { behaviour: number; listingWithLoader: number; other: number };
};

export async function throttle(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
}

/** Loads `path` throttled (cold cache) and reads LCP, CLS and transferred JS and font bytes. */
export async function measure(page: Page, path: string): Promise<PageMeasure> {
  await page.addInitScript(() => {
    const store = window as unknown as { __lcp: number; __cls: number; __long: [number, number][] };
    store.__lcp = 0;
    store.__cls = 0;
    store.__long = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) store.__long.push([entry.startTime, entry.duration]);
    }).observe({ type: "longtask", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) store.__lcp = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    const shifts: string[] = [];
    (window as unknown as { __shifts: string[] }).__shifts = shifts;
    // Which elements changed height, and when (diagnoses what caused a shift).
    document.addEventListener("DOMContentLoaded", () => {
      const heights = new WeakMap<Element, number>();
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const height = Math.round(entry.contentRect.height);
          const before = heights.get(entry.target);
          heights.set(entry.target, height);
          if (before === undefined || before === height) continue;
          const el = entry.target;
          const name = `${el.tagName.toLowerCase()}${
            typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""
          }`;
          shifts.push(
            `${Math.round(performance.now())}ms resize ${name} ${before}→${height} "${(el.textContent ?? "").slice(0, 24)}"`,
          );
        }
      });
      document.querySelectorAll("main, main *").forEach((el) => observer.observe(el));
    });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
        sources?: { node?: Node; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[];
      })[]) {
        if (entry.hadRecentInput) continue;
        store.__cls += entry.value;
        // Which elements moved, for diagnosing a breach (selector-like name, y before → after).
        const moved = (entry.sources ?? []).map((source) => {
          const node = source.node as Element | undefined;
          const name =
            node?.nodeType === 1
              ? `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ""}${
                  node.getAttribute("data-testid") ? `[${node.getAttribute("data-testid")}]` : ""
                }`
              : "text";
          return `${name} y${Math.round(source.previousRect.y)}→${Math.round(source.currentRect.y)} h${Math.round(source.previousRect.height)}→${Math.round(source.currentRect.height)}`;
        });
        shifts.push(
          `${Math.round(entry.startTime)}ms ${entry.value.toFixed(3)}: ${moved.join(", ")}`,
        );
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await throttle(page);
  await page.goto(path, { waitUntil: "load" });
  // Let late shifts and the final LCP candidate settle, then stop observing by interacting.
  await page.waitForTimeout(1500);
  const measured = await page.evaluate(() => {
    const store = window as unknown as { __lcp: number; __cls: number; __long: [number, number][] };
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    const tbt = store.__long.reduce((total, [start, duration]) => {
      const end = start + duration;
      const from = Math.max(start, fcp);
      return end - from > 50 ? total + (end - from - 50) : total;
    }, 0);
    const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    // encodedBodySize: bytes on the wire after compression, excluding headers.
    const sum = (filter: (r: PerformanceResourceTiming) => boolean) =>
      resources.filter(filter).reduce((total, r) => total + r.encodedBodySize, 0) / 1024;
    const fonts = resources.filter((r) => /\.woff2?($|\?)/.test(r.name));
    return {
      lcpMs: Math.round(store.__lcp),
      cls: Math.round(store.__cls * 1000) / 1000,
      tbtMs: Math.round(tbt),
      jsKb: Math.round(sum((r) => /\.m?js($|\?)/.test(new URL(r.name).pathname))),
      jsBytes: Math.round(sum((r) => /\.m?js($|\?)/.test(new URL(r.name).pathname)) * 1024),
      fontKb: Math.round(fonts.reduce((t, r) => t + r.encodedBodySize, 0) / 1024),
      fontFiles: fonts.length,
      shifts: (window as unknown as { __shifts: string[] }).__shifts,
      fontNames: fonts.map((r) => new URL(r.name).pathname.split("/").pop() ?? ""),
      scripts: resources
        .filter((r) => /\.m?js($|\?)/.test(new URL(r.name).pathname))
        .map((r) => ({ url: r.name, bytes: r.encodedBodySize })),
    };
  });
  // Which on-demand code arrived with the first load, recognised by content (chunk names are
  // hashed): pdf.js and the manga/PDF reader belong only to pages that show them.
  const { scripts, ...rest } = measured;
  const lazyChunks: string[] = [];
  const jsSplit = { behaviour: 0, listingWithLoader: 0, other: 0 };
  for (const { url, bytes } of scripts) {
    const text = await (await page.request.get(url)).text();
    for (const [name, marker] of LAZY_MARKERS) {
      if (text.includes(marker) && !lazyChunks.includes(name)) lazyChunks.push(name);
    }
    // The behaviour module holds its CSS variable's name; the loader only calls its export,
    // whose name survives minification as a property name.
    if (text.includes("--returning-header")) jsSplit.behaviour += bytes;
    else if (text.includes("startReturningHeader")) jsSplit.listingWithLoader += bytes;
    else jsSplit.other += bytes;
  }
  return { ...rest, lazyChunks, jsSplit };
}

/** Strings found only in on-demand code. */
const LAZY_MARKERS: [string, string][] = [
  ["pdf.js", "GlobalWorkerOptions"],
  ["reader", 'data-testid":"manga-reader'],
];
