"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { ReaderTheme } from "@/lib/manga/css";
import {
  isImagePage,
  isPdfPage,
  isTreePage,
  pageFileProblems,
  styleFileProblems,
  type MangaPageEntry,
  type PageFile,
  type StyleFile,
} from "@/lib/manga/model";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { READING_END_EVENT } from "@/features/analytics/beacon";
import { Glyph } from "@/components/ui/Glyph";
import { expand, left, right, sliders } from "@/components/ui/icon-paths";
import { Link } from "@/i18n/navigation";
import { MangaPage } from "../MangaPage";
import { PageFrame } from "../PageFrame";
import { ImagePage, PdfPage } from "./MediaPages";
import { pickVariant, preloadIndices } from "./preload";

/*
 * The manga reader (Phase 3 M5, plan section 2.3), shared by the admin preview and the public
 * chapter page. All behaviour is ours; nothing from an uploaded file runs.
 *
 * Pages are fetched one by one from /media/<id>, the publication-aware route: visitors get a
 * page only while its chapter is published and public, and the administrator (aal2) also for
 * drafts. Every page and the stylesheet are validated again here before they are rendered,
 * and rendering itself uses only the allow-list (React elements, scoped CSS).
 *
 * P7-5 Batch C (owner, 2026-12-17):
 * - Each page is laid out at a fixed width (its 100% size) and scaled with a transform, so art,
 *   text and panels grow and shrink together and nothing reflows. At 100% a page takes the
 *   column; in the one-page and two-page layouts an image or PDF page fits the screen's height.
 *   Zoom goes from 50% to 400% with the same steps for buttons, keys and pinch, and keeps the
 *   point in view where it was.
 * - Only the pages scroll sideways (a zoomed page); the side arrows are outside that scrolling
 *   area, so they stay at the middle of the screen along the whole page.
 * - A page turn shows the top of the new page with the page counter; opening the reader and
 *   changing settings do not move the page.
 * - The theme sets the reader's own colour tokens: Light and Dark whatever the site's theme,
 *   "As the device" following the device. The artwork keeps its own colours.
 */

/** A page of the reader: a vector page tree, an image page or a PDF page. */
export type ReaderPage = MangaPageEntry;

export type ReaderLabels = {
  region: string;
  previous: string;
  next: string;
  /** "Page {page} of {total}" */
  counter: string;
  /** "Pages {first}–{last} of {total}" */
  counterSpread: string;
  goTo: string;
  layout: string;
  single: string;
  spread: string;
  vertical: string;
  direction: string;
  ltr: string;
  rtl: string;
  theme: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  zoomIn: string;
  zoomOut: string;
  zoomReset: string;
  fullscreen: string;
  exitFullscreen: string;
  /** The disclosure that holds the secondary settings on narrow screens. */
  options: string;
  /** The last page's way on, when there is a next chapter. */
  nextChapter: string;
  loading: string;
  failed: string;
};

type Mode = "single" | "spread" | "vertical";
type Dir = "ltr" | "rtl";
type ThemeChoice = "system" | ReaderTheme;
type Loaded = PageFile | "error";

/** Zoom steps, shared by the buttons, the keys and pinch. */
export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;
/** How long real full screen may take to start before the window-filling backup is used. */
const FULLSCREEN_WAIT_MS = 1000;
/** Room kept for the toolbar and the page counter when a page fits the screen's height. */
const CHROME_PX = 96;
/** Space between the two pages of a spread, and between pages when scrolling. */
const SPREAD_GAP = 8;
/** A PDF page's shape is known only once drawn; until then, the usual portrait page. */
const PORTRAIT = 1 / Math.SQRT2;

const nearestZoom = (target: number) =>
  ZOOMS.reduce<number>((best, z) => (Math.abs(z - target) < Math.abs(best - target) ? z : best), 1);

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

async function fetchJson(id: string): Promise<unknown> {
  const response = await fetch(`/media/${id}`, { credentials: "same-origin" });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

// The direction is remembered only when the reader chose it (`dirChoice`); otherwise the
// work's default applies, even if it changes later (M6-2). An older `dir` entry is ignored:
// it was saved on every visit, so it does not show a choice.
function readSettings(key: string): {
  mode?: Mode;
  dir?: Dir;
  theme?: ThemeChoice;
  page?: number;
  done?: boolean;
} {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, unknown>;
    return {
      mode: ["single", "spread", "vertical"].includes(value.mode as string)
        ? (value.mode as Mode)
        : undefined,
      dir: value.dirChoice === "rtl" || value.dirChoice === "ltr" ? value.dirChoice : undefined,
      theme: ["system", "light", "dark"].includes(value.theme as string)
        ? (value.theme as ThemeChoice)
        : undefined,
      page: Number.isInteger(value.page) ? (value.page as number) : undefined,
      done: value.done === true,
    };
  } catch {
    return {};
  }
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));

/**
 * A page at a zoom: laid out once at its 100% width and scaled geometrically (a transform), so
 * text, art and panels keep exactly their 100% layout at every zoom: no reflow, no different
 * line breaks. The outer box takes the scaled size, so the page scrolls and centres as a whole.
 */
function ZoomBox({
  id,
  className,
  index,
  width,
  fallbackWidth,
  zoom,
  children,
}: {
  id?: string;
  className: string;
  index: number;
  /** The 100% width in CSS px; null before the reader has measured (first paint). */
  width: number | null;
  /** The same width in CSS, for the first paint. */
  fallbackWidth: string;
  zoom: number;
  children: ReactNode;
}) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = inner.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const size = entries[0]?.borderBoxSize?.[0]?.blockSize ?? element.offsetHeight;
      setHeight((current) => (current === size ? current : size));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const scaled = width !== null && zoom !== 1;
  return (
    <div
      id={id}
      className={className}
      data-reader-page=""
      data-index={index}
      style={
        width === null
          ? { width: fallbackWidth }
          : {
              width: `${width * zoom}px`,
              ...(scaled && height !== null ? { height: `${height * zoom}px` } : {}),
            }
      }
    >
      <div
        ref={inner}
        style={
          width === null
            ? undefined
            : {
                width: `${width}px`,
                ...(scaled ? { transform: `scale(${zoom})`, transformOrigin: "0 0" } : {}),
              }
        }
      >
        {children}
      </div>
    </div>
  );
}

export function MangaReader({
  pages,
  styleId,
  storageKey,
  fontClass,
  labels,
  locale,
  lang,
  defaultDir = "ltr",
  scope = "reader",
  nextChapter,
}: {
  pages: ReaderPage[];
  styleId: string | null;
  /** Progress and settings are kept on this device under this key (work and chapter). */
  storageKey: string;
  fontClass: string;
  labels: ReaderLabels;
  locale: "ne" | "en";
  lang?: string;
  /** The work's reading direction; a direction the reader chose on this device wins. */
  defaultDir?: Dir;
  scope?: string;
  /** Offered after the last page (public chapter pages; locale-free path). */
  nextChapter?: { href: string; title: string; lang?: string };
}) {
  const count = pages.length;
  const uid = useId();
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<Mode>("single");
  const [dir, setDir] = useState<Dir>(defaultDir);
  const [dirChosen, setDirChosen] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>("system");
  const [deviceDark, setDeviceDark] = useState<boolean | null>(null);
  const [zoom, setZoom] = useState(1);
  const [wide, setWide] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  /** The backup for full screen: the reader fills the browser window. */
  const [windowFill, setWindowFill] = useState(false);
  /** The reader's height when it began to fill the window: its place in the page is kept. */
  const [fillSpace, setFillSpace] = useState(0);
  const expanded = fullscreen || windowFill;
  const fullscreenWait = useRef<number | null>(null);
  /** The reader has asked for full screen and not cancelled it since. */
  const wantFullscreen = useRef(false);
  const inRealFullscreen = useRef(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});
  const [style, setStyle] = useState<StyleFile | null | "error">(null);
  /** The width pages may take at 100% (the scrolling area), and the screen's height. */
  const [room, setRoom] = useState({ width: 0, height: 0 });
  /** PDF pages' shapes (width / height), once drawn. */
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const requested = useRef(new Set<string>());
  const turned = useRef(false);
  const anchor = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const digits = useCallback((n: number) => toLocaleDigits(n, locale), [locale]);

  const spread = mode === "spread" && wide;
  const step = spread ? 2 : 1;
  const first = spread ? index - (index % 2) : index;

  /* Phase 6: the last page is on screen; the analytics beacon counts an estimated read (D2). */
  const atEnd = ready && count > 0 && (mode === "vertical" ? index : first + step - 1) >= count - 1;
  useEffect(() => {
    if (atEnd) root.current?.dispatchEvent(new Event(READING_END_EVENT, { bubbles: true }));
  }, [atEnd]);

  /* ── Start: settings, then the page from the address (#p-5) or the remembered one ──── */
  useEffect(() => {
    const saved = readSettings(storageKey);
    /* eslint-disable react-hooks/set-state-in-effect -- reading the device's saved settings once */
    if (saved.mode) setMode(saved.mode);
    if (saved.dir) {
      setDir(saved.dir);
      setDirChosen(true);
    }
    if (saved.theme) setTheme(saved.theme);
    const fromHash = /^#p-(\d{1,4})$/.exec(window.location.hash);
    // A link to a page (#p-5) wins; a chapter read to its end starts again at page 1
    // (P7-5 Batch C); otherwise the remembered place.
    const wanted = fromHash ? Number(fromHash[1]) - 1 : saved.done ? 0 : (saved.page ?? 0);
    setIndex(Math.min(Math.max(wanted, 0), Math.max(count - 1, 0)));
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    const media = window.matchMedia("(min-width: 64rem)");
    const onWide = () => setWide(media.matches);
    onWide();
    media.addEventListener("change", onWide);
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    const onScheme = () => setDeviceDark(scheme.matches);
    onScheme();
    scheme.addEventListener("change", onScheme);
    const onHash = () => {
      const match = /^#p-(\d{1,4})$/.exec(window.location.hash);
      if (match) setIndex(Math.min(Math.max(Number(match[1]) - 1, 0), count - 1));
    };
    window.addEventListener("hashchange", onHash);
    const onFullscreen = () => {
      const ours = document.fullscreenElement === root.current;
      // A request the reader has since cancelled (closed the backup, or tapped again while
      // waiting) that the browser grants late: left at once, never reopened.
      if (ours && !wantFullscreen.current) {
        void document.exitFullscreen?.();
        return;
      }
      setFullscreen(ours);
      if (ours) {
        // Real full screen that starts late replaces the window-filling backup: never both.
        inRealFullscreen.current = true;
        if (fullscreenWait.current !== null) window.clearTimeout(fullscreenWait.current);
        fullscreenWait.current = null;
        setWindowFill(false);
      } else if (inRealFullscreen.current) {
        // Left real full screen (the button, Escape or the browser): nothing is wanted any more.
        inRealFullscreen.current = false;
        wantFullscreen.current = false;
      }
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      media.removeEventListener("change", onWide);
      scheme.removeEventListener("change", onScheme);
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [storageKey, count]);

  /* ── Remember progress and settings; keep the address in step ──────────────────────── */
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          mode,
          theme,
          page: index,
          ...(dirChosen ? { dirChoice: dir } : {}),
          ...(atEnd ? { done: true } : {}),
        }),
      );
    } catch {
      // Storage full or blocked: reading still works.
    }
    const hash = `#p-${index + 1}`;
    if (window.location.hash !== hash) {
      window.history.replaceState(window.history.state, "", hash);
    }
  }, [ready, storageKey, mode, dir, dirChosen, theme, index, atEnd]);

  /* ── The room pages have: the scrolling area's width and the screen's height ───────── */
  useLayoutEffect(() => {
    const area = scroller.current;
    if (!area) return;
    const measure = () => {
      // Unrounded, so the measured width is exactly the 100% of the first paint.
      const width = area.getBoundingClientRect().width;
      const height = window.innerHeight;
      setRoom((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [mode, expanded]);

  /* ── Loading (validated) ────────────────────────────────────────────────────────────── */
  const load = useCallback((page: ReaderPage | undefined) => {
    // Image and PDF pages load themselves (the browser and pdf.js); page trees are fetched here.
    if (!page || !("tree" in page) || requested.current.has(page.tree)) return;
    requested.current.add(page.tree);
    fetchJson(page.tree)
      .then((value) => {
        const ok = pageFileProblems(value).length === 0 && (value as PageFile).id === page.id;
        setLoaded((current) => ({ ...current, [page.tree]: ok ? (value as PageFile) : "error" }));
      })
      .catch(() => setLoaded((current) => ({ ...current, [page.tree]: "error" })));
  }, []);

  useEffect(() => {
    if (!styleId) return;
    let live = true;
    fetchJson(styleId)
      .then((value) => {
        if (live) setStyle(styleFileProblems(value).length === 0 ? (value as StyleFile) : "error");
      })
      .catch(() => live && setStyle("error"));
    return () => {
      live = false;
    };
  }, [styleId]);

  useEffect(() => {
    if (!ready || mode === "vertical") return;
    // The view, the previous view and the next three pages (R4), so turning is instant.
    const width = (window.innerWidth * Math.min(window.devicePixelRatio || 1, 3)) / step;
    for (const i of preloadIndices(first, step, count)) {
      const page = pages[i];
      if (!page) continue;
      if (isImagePage(page)) {
        // Fetched into the browser cache through the same publication-aware route.
        new Image().src = `/media/${pickVariant(page.img, width).id}`;
      } else load(page);
    }
  }, [ready, mode, first, step, count, pages, load]);

  /* ── Navigation ────────────────────────────────────────────────────────────────────── */
  const go = useCallback(
    (target: number) => {
      const clamped = Math.min(Math.max(target, 0), count - 1);
      if (mode === "vertical") {
        setIndex(clamped);
        document.getElementById(`${scope}-p-${clamped + 1}`)?.scrollIntoView({ block: "start" });
        return;
      }
      const shown = spread ? clamped - (clamped % 2) : clamped;
      if (shown === first) return;
      turned.current = true;
      setIndex(clamped);
    },
    [count, mode, scope, spread, first],
  );
  const forward = useCallback(() => go(first + step), [go, first, step]);
  const back = useCallback(() => go(first - step), [go, first, step]);

  // After a page turn: the top of the new page, with the page counter in view. Nothing moves
  // when the reader opens or a setting changes (only `go` sets `turned`).
  useLayoutEffect(() => {
    if (!turned.current) return;
    turned.current = false;
    const area = scroller.current;
    if (area) area.scrollLeft = dir === "rtl" ? area.scrollWidth : 0;
    const counter = root.current?.querySelector<HTMLElement>("[data-testid=page-counter]");
    if (!counter) return;
    const box = counter.getBoundingClientRect();
    const view =
      expanded && root.current
        ? root.current.getBoundingClientRect()
        : { top: 0, bottom: window.innerHeight };
    const height = view.bottom - view.top;
    if (box.top >= view.top && box.top <= view.top + height * 0.25) return;
    counter.scrollIntoView({ block: "start" });
  }, [first, dir, expanded]);

  // Leaving the scrolling layout from far down a chapter: the page shown is brought into view
  // (the long list is gone, so the window would otherwise be left below the reader).
  const previousMode = useRef(mode);
  useLayoutEffect(() => {
    const was = previousMode.current;
    previousMode.current = mode;
    if (was !== "vertical" || mode === "vertical") return;
    const counter = root.current?.querySelector<HTMLElement>("[data-testid=page-counter]");
    const box = counter?.getBoundingClientRect();
    if (counter && box && (box.top < 0 || box.top > window.innerHeight)) {
      counter.scrollIntoView({ block: "start" });
    }
  }, [mode]);

  /* ── Zoom: the same steps everywhere; the point in view stays in view ───────────────── */
  const zoomRef = useRef(zoom);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  const zoomTo = useCallback((next: number) => {
    const target = Math.min(Math.max(next, ZOOM_MIN), ZOOM_MAX);
    if (target === zoomRef.current) return;
    const area = scroller.current?.getBoundingClientRect();
    const box = stage.current?.getBoundingClientRect();
    if (area && box && box.width > 0 && box.height > 0) {
      const x = area.left + area.width / 2;
      const y = Math.min(Math.max(window.innerHeight / 2, box.top), box.bottom);
      anchor.current = {
        x,
        y,
        px: Math.min(Math.max((x - box.left) / box.width, 0), 1),
        py: Math.min(Math.max((y - box.top) / box.height, 0), 1),
      };
    }
    setZoom(target);
  }, []);
  const zoomBy = useCallback(
    (delta: number) => {
      const at = ZOOMS.indexOf(zoomRef.current as (typeof ZOOMS)[number]);
      zoomTo(ZOOMS[Math.min(Math.max((at < 0 ? 2 : at) + delta, 0), ZOOMS.length - 1)]!);
    },
    [zoomTo],
  );
  useLayoutEffect(() => {
    const point = anchor.current;
    anchor.current = null;
    const area = scroller.current;
    const box = stage.current?.getBoundingClientRect();
    if (!point || !area || !box) return;
    area.scrollLeft += box.left + point.px * box.width - point.x;
    const dy = box.top + point.py * box.height - point.y;
    if (root.current?.dataset.expanded) {
      root.current.scrollBy(0, dy);
    } else window.scrollBy(0, dy);
  }, [zoom]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "Escape" && windowFill) {
        event.preventDefault();
        wantFullscreen.current = false;
        setWindowFill(false);
        return;
      }
      if (isTyping(event.target)) return;
      // A zoomed page larger than the screen: with its scroll area focused, the arrow keys pan
      // it (the browser's own scrolling) instead of turning the page.
      if (
        event.key.startsWith("Arrow") &&
        event.target === scroller.current &&
        zoomRef.current > 1
      ) {
        return;
      }
      const flip = dir === "rtl";
      const keys: Record<string, (() => void) | undefined> = {
        ArrowRight: mode === "vertical" ? undefined : flip ? back : forward,
        ArrowLeft: mode === "vertical" ? undefined : flip ? forward : back,
        PageDown: mode === "vertical" ? undefined : forward,
        PageUp: mode === "vertical" ? undefined : back,
        Home: () => go(0),
        End: () => go(count - 1),
        "+": () => zoomBy(1),
        "=": () => zoomBy(1),
        "-": () => zoomBy(-1),
        "0": () => zoomTo(1),
      };
      const action = keys[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dir, mode, forward, back, go, count, zoomBy, zoomTo, windowFill]);

  /* ── Swipe (one finger, page not wider than the screen) and pinch (two fingers) ─────── */
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ x: number; y: number; distance: number; zoom: number } | null>(null);
  const onPointerDown = (event: React.PointerEvent) => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.current.values()];
    gesture.current = {
      x: points[0]!.x,
      y: points[0]!.y,
      distance:
        points.length === 2
          ? Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y)
          : 0,
      zoom,
    };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.current.values()];
    const start = gesture.current;
    if (points.length === 2 && start && start.distance > 0) {
      const distance = Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y);
      zoomTo(nearestZoom(start.zoom * (distance / start.distance)));
    }
  };
  const onPointerUp = (event: React.PointerEvent) => {
    const start = gesture.current;
    const wasPinch = pointers.current.size > 1 || (start?.distance ?? 0) > 0;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size > 0) return;
    gesture.current = null;
    if (!start || wasPinch || zoom > 1 || mode === "vertical") return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const towardsNext = dir === "rtl" ? dx > 0 : dx < 0;
    if (towardsNext) forward();
    else back();
  };

  /* ── Full screen, with a backup that fills the browser window ───────────────────────── */
  // Real full screen where the browser offers it. Where it is missing, refused or has not
  // started within FULLSCREEN_WAIT_MS (some embedded browsers never answer; iPhone Safari has
  // no element full screen), the reader fills the window instead (P7-5 Batch C).
  const toggleFullscreen = () => {
    const element = root.current;
    if (!element) return;
    if (fullscreenWait.current !== null) window.clearTimeout(fullscreenWait.current);
    fullscreenWait.current = null;
    // Open, opening or waiting for the browser: close it all, and keep it closed (a late answer
    // to the request is ignored or left at once).
    if (wantFullscreen.current || windowFill || document.fullscreenElement === element) {
      wantFullscreen.current = false;
      setWindowFill(false);
      if (document.fullscreenElement === element) void document.exitFullscreen?.();
      return;
    }
    wantFullscreen.current = true;
    const fallBack = () => {
      if (fullscreenWait.current !== null) window.clearTimeout(fullscreenWait.current);
      fullscreenWait.current = null;
      if (!wantFullscreen.current || document.fullscreenElement === element) return;
      setFillSpace(element.getBoundingClientRect().height);
      setWindowFill(true);
    };
    if (typeof element.requestFullscreen !== "function" || document.fullscreenEnabled === false) {
      fallBack();
      return;
    }
    fullscreenWait.current = window.setTimeout(fallBack, FULLSCREEN_WAIT_MS);
    try {
      void element.requestFullscreen().catch(fallBack);
    } catch {
      fallBack();
    }
  };

  // While the reader fills the window: the page behind neither scrolls nor takes the focus or
  // the screen reader (inert); leaving returns to the same place.
  const unmounting = useRef(false);
  useLayoutEffect(() => {
    // Reset on every mount: React's development Strict Mode mounts twice.
    unmounting.current = false;
    const element = root.current;
    return () => {
      // Leaving the page (another chapter, Back or Forward; Next keeps the old page hidden):
      // no full screen of a hidden reader and no backup left behind.
      unmounting.current = true;
      wantFullscreen.current = false;
      if (fullscreenWait.current !== null) window.clearTimeout(fullscreenWait.current);
      fullscreenWait.current = null;
      if (element && document.fullscreenElement === element) void document.exitFullscreen?.();
      // Hidden pages stop listening for full-screen changes: reset here, not on the event.
      inRealFullscreen.current = false;
      setFullscreen(false);
      setWindowFill(false);
    };
  }, []);
  useLayoutEffect(() => {
    const element = root.current;
    if (!windowFill || !element) return;
    const html = document.documentElement;
    const place = window.scrollY;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    const made: HTMLElement[] = [];
    for (let node: HTMLElement | null = element; node && node !== document.body;) {
      const parent: HTMLElement | null = node.parentElement;
      for (const sibling of parent ? [...parent.children] : []) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          made.push(sibling);
        }
      }
      node = parent;
    }
    return () => {
      for (const sibling of made) sibling.inert = false;
      html.style.overflow = overflow;
      if (!unmounting.current) window.scrollTo(0, place);
    };
  }, [windowFill]);

  /* ── Vertical mode: load pages near the screen and follow the page being read ──────── */
  useEffect(() => {
    if (!ready || mode !== "vertical") return;
    const near = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting)
            load(pages[Number((entry.target as HTMLElement).dataset.index)]);
        }
      },
      { rootMargin: "150% 0px" },
    );
    const reading = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setIndex(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    const nodes = root.current?.querySelectorAll<HTMLElement>("[data-reader-page]") ?? [];
    nodes.forEach((node) => {
      near.observe(node);
      reading.observe(node);
    });
    // After the pages have their measured widths (and heights).
    // Page 1 is where the reader already is: no jump past the title on opening or switching.
    const frame =
      index > 0
        ? requestAnimationFrame(() =>
            document.getElementById(`${scope}-p-${index + 1}`)?.scrollIntoView({ block: "start" }),
          )
        : 0;
    return () => {
      if (frame) cancelAnimationFrame(frame);
      near.disconnect();
      reading.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- index only matters when entering vertical mode
  }, [ready, mode, pages, load, scope]);

  // The reader's colours: its own tokens. "As the device" follows the device, not the site.
  const shownTheme: ReaderTheme | undefined =
    theme === "system" ? (deviceDark === null ? undefined : deviceDark ? "dark" : "light") : theme;
  const forced: ReaderTheme | undefined = theme === "system" ? undefined : theme;
  const styleFile = style === "error" ? null : style;
  const styleReady = !styleId || style !== null;
  const onPdfSize = useCallback((id: string, ratio: number) => {
    setRatios((current) =>
      Math.abs((current[id] ?? 0) - ratio) < 0.0001 ? current : { ...current, [id]: ratio },
    );
  }, []);

  /** A page's width at 100%, in CSS pixels (null until the room is measured). */
  const baseWidth = (page: ReaderPage): number | null => {
    if (!room.width) return null;
    const column = spread ? Math.max((room.width - SPREAD_GAP) / 2, 0) : room.width;
    if (mode === "vertical" || isTreePage(page)) return column;
    const ratio = isImagePage(page)
      ? page.w / page.h
      : (ratios[page.id] ?? (page.w && page.h ? page.w / page.h : PORTRAIT));
    return Math.min(column, Math.max((room.height - CHROME_PX) * ratio, 120));
  };

  const renderPage = (i: number, width: number | null): ReactNode => {
    const page = pages[i];
    if (!page) return null;
    const label = fill(labels.counter, { page: digits(i + 1), total: digits(count) });
    const shown = width === null ? null : Math.ceil(width * zoom);
    if (isImagePage(page)) {
      const alt =
        (locale === "ne" ? page.alt.ne || page.alt.en : page.alt.en || page.alt.ne) || label;
      return <ImagePage page={page} alt={alt} shownWidth={shown} />;
    }
    if (isPdfPage(page)) {
      return (
        <PdfPage
          page={page}
          label={label}
          loading={labels.loading}
          failed={labels.failed}
          shownWidth={shown}
          onSize={onPdfSize}
        />
      );
    }
    const value = loaded[page.tree];
    if (!value || !styleReady) {
      return (
        <p
          className="flex min-h-64 items-center justify-center text-sm opacity-70"
          style={page.w && page.h ? { aspectRatio: `${page.w} / ${page.h}` } : undefined}
        >
          {labels.loading}
        </p>
      );
    }
    if (value === "error") {
      return (
        <p role="alert" className="flex min-h-64 items-center justify-center text-sm">
          {labels.failed}
        </p>
      );
    }
    return (
      <MangaPage
        page={value}
        style={styleFile}
        scope={scope}
        fontClass={fontClass}
        label={label}
        theme={forced}
      />
    );
  };

  /**
   * The same width in CSS, for the first paint (server HTML, before the reader has measured):
   * the page has its final size at once, so nothing shifts when the reader starts (CLS).
   */
  const cssWidth = (page: ReaderPage): string => {
    const column = spread ? `calc(50% - ${SPREAD_GAP / 2}px)` : "100%";
    if (mode === "vertical" || isTreePage(page)) return column;
    const ratio = isImagePage(page)
      ? page.w / page.h
      : (ratios[page.id] ?? (page.w && page.h ? page.w / page.h : PORTRAIT));
    return `min(${column}, max(calc((100vh - ${CHROME_PX}px) * ${ratio.toFixed(4)}), 120px))`;
  };

  /** One page in its box: laid out at its 100% width, scaled as a whole by the zoom. */
  const pageBox = (i: number, extra?: { id?: string; className?: string }) => {
    const page = pages[i];
    if (!page) return null;
    const width = baseWidth(page);
    return (
      <ZoomBox
        key={page.id}
        id={extra?.id}
        className={`reader-page ${extra?.className ?? ""}`}
        index={i}
        width={width}
        fallbackWidth={cssWidth(page)}
        zoom={zoom}
      >
        {renderPage(i, width)}
      </ZoomBox>
    );
  };

  const counter = useMemo(() => {
    if (spread && first + 1 < count) {
      return fill(labels.counterSpread, {
        first: digits(first + 1),
        last: digits(first + 2),
        total: digits(count),
      });
    }
    return fill(labels.counter, { page: digits(first + 1), total: digits(count) });
  }, [spread, first, count, labels, digits]);

  const control = "min-h-8 rounded border border-parchment bg-transparent px-2 py-1 text-sm";
  const button = `inline-flex min-w-8 items-center justify-center gap-1.5 ${control} disabled:opacity-40`;
  const atLast = first + step > count - 1;
  const gestures = {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: (event: React.PointerEvent) => {
      pointers.current.delete(event.pointerId);
      gesture.current = null;
    },
  };

  // When a zoomed page is larger than the screen, its scroll area takes the keyboard focus (WCAG
  // 2.1.1; axe scrollable-region-focusable), named by the page it shows.
  const pannable =
    zoom > 1 ? ({ tabIndex: 0, role: "group", "aria-label": counter } as const) : ({} as const);

  if (count === 0) return null;

  // The page turns after the page, in reading order: the next page is on the right when
  // reading left to right and on the left when reading right to left.
  const previousTurn = (
    <button
      type="button"
      className={`reader-turn ${button}`}
      onClick={back}
      disabled={first <= 0}
      data-testid="turn-previous"
    >
      <Glyph d={dir === "rtl" ? right : left} />
      {labels.previous}
    </button>
  );
  const chapterTurn = nextChapter ? (
    <Link href={nextChapter.href} className={`reader-turn ${button}`} data-testid="turn-chapter">
      <span>
        {labels.nextChapter}
        <span className="sr-only">: </span>
        <span className="reader-turn-title" lang={nextChapter.lang}>
          {nextChapter.title}
        </span>
      </span>
      <Glyph d={dir === "rtl" ? left : right} />
    </Link>
  ) : null;
  const nextTurn =
    atLast && chapterTurn ? (
      chapterTurn
    ) : (
      <button
        type="button"
        className={`reader-turn ${button}`}
        onClick={forward}
        disabled={atLast}
        data-testid="turn-next"
      >
        {labels.next}
        <Glyph d={dir === "rtl" ? left : right} />
      </button>
    );

  return (
    <>
      {/* While the reader fills the window, this keeps its place, so the page behind does not
          move. */}
      {windowFill ? (
        <div aria-hidden="true" style={{ height: `${fillSpace}px` }} data-testid="reader-space" />
      ) : null}
      <section
        ref={root}
        aria-label={labels.region}
        className={`manga-reader space-y-3 bg-paper text-ink ${fullscreen ? "overflow-auto p-4" : ""} ${windowFill ? "reader-window" : ""}`}
        data-testid="manga-reader"
        data-expanded={fullscreen ? "fullscreen" : windowFill ? "window" : undefined}
        data-mode={spread ? "spread" : mode === "spread" ? "single" : mode}
        data-dir={dir}
        data-theme={shownTheme}
        data-theme-choice={theme}
        data-zoom={zoom}
      >
        {/* P7-5 Batch C: one compact row. On narrow screens the page selector stays in view and
          the other settings sit behind "Reading options"; from 48rem everything is inline. */}
        <div className="reader-toolbar" data-testid="reader-toolbar">
          <div className="reader-field">
            <label htmlFor={`${uid}-goTo`}>{labels.goTo}</label>
            <select
              id={`${uid}-goTo`}
              className={control}
              value={first}
              onChange={(e) => go(Number(e.target.value))}
            >
              {pages.map((page, i) => (
                <option key={page.id} value={i}>
                  {digits(i + 1)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className={`reader-options-toggle ${button} md:hidden`}
            aria-expanded={optionsOpen}
            aria-controls={`${uid}-options`}
            onClick={() => setOptionsOpen((open) => !open)}
            data-testid="reader-options-toggle"
          >
            <Glyph d={sliders} />
            {labels.options}
          </button>
          <div
            id={`${uid}-options`}
            className="reader-options"
            data-open={optionsOpen ? "true" : "false"}
            data-testid="reader-options"
          >
            <div className="reader-field">
              <label htmlFor={`${uid}-layout`}>{labels.layout}</label>
              <select
                id={`${uid}-layout`}
                className={control}
                value={mode}
                onChange={(e) => setMode(e.target.value as Mode)}
              >
                <option value="single">{labels.single}</option>
                <option value="spread">{labels.spread}</option>
                <option value="vertical">{labels.vertical}</option>
              </select>
            </div>
            <div className="reader-field">
              <label htmlFor={`${uid}-direction`}>{labels.direction}</label>
              <select
                id={`${uid}-direction`}
                className={control}
                value={dir}
                onChange={(e) => {
                  setDir(e.target.value as Dir);
                  setDirChosen(true);
                }}
              >
                <option value="ltr">{labels.ltr}</option>
                <option value="rtl">{labels.rtl}</option>
              </select>
            </div>
            <div className="reader-field">
              <label htmlFor={`${uid}-theme`}>{labels.theme}</label>
              <select
                id={`${uid}-theme`}
                className={control}
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemeChoice)}
              >
                <option value="system">{labels.themeSystem}</option>
                <option value="light">{labels.themeLight}</option>
                <option value="dark">{labels.themeDark}</option>
              </select>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                className={button}
                aria-label={labels.zoomOut}
                disabled={zoom <= ZOOM_MIN}
                onClick={() => zoomBy(-1)}
              >
                {/* System font: in Lora this glyph fetched two extra font files (Phase 4 R6). */}
                <span aria-hidden="true" className="font-sans">
                  −
                </span>
              </button>
              <button
                type="button"
                className={button}
                // The name starts with the visible text (WCAG 2.5.3, label in name).
                aria-label={`${digits(Math.round(zoom * 100))}%, ${labels.zoomReset}`}
                disabled={zoom === 1}
                onClick={() => zoomTo(1)}
                data-testid="zoom-level"
              >
                {digits(Math.round(zoom * 100))}%
              </button>
              <button
                type="button"
                className={button}
                aria-label={labels.zoomIn}
                disabled={zoom >= ZOOM_MAX}
                onClick={() => zoomBy(1)}
              >
                <span aria-hidden="true">+</span>
              </button>
            </div>
            <button type="button" className={button} onClick={toggleFullscreen}>
              <Glyph d={expand} />
              {expanded ? labels.exitFullscreen : labels.fullscreen}
            </button>
          </div>
        </div>

        {mode === "vertical" ? (
          <div
            ref={scroller}
            className="reader-scroller"
            style={{ touchAction: zoom > 1 ? "pan-x pan-y" : "pan-y" }}
            {...gestures}
            {...pannable}
            data-testid="reader-viewport"
          >
            <ol
              ref={stage as React.RefObject<HTMLOListElement>}
              className="reader-stage reader-stage-column"
              data-testid="reader-pages"
              data-measured={room.width ? "" : undefined}
              lang={lang}
            >
              {pages.map((_, i) => (
                <li key={pages[i]!.id}>
                  {pageBox(i, { id: `${scope}-p-${i + 1}`, className: "scroll-mt-4" })}
                </li>
              ))}
            </ol>
            {chapterTurn ? (
              <div className="reader-turns" data-testid="reader-turns">
                {chapterTurn}
              </div>
            ) : null}
          </div>
        ) : (
          <>
            <PageFrame
              index={first}
              count={count}
              previous={{ onClick: back, disabled: first <= 0 }}
              next={{ onClick: forward, disabled: atLast }}
              labels={{ previous: labels.previous, next: labels.next, counter }}
              dir={dir}
            >
              {/* Only the pages scroll sideways, so the arrows beside them stay in view. */}
              <div
                ref={scroller}
                className="reader-scroller"
                style={{ touchAction: zoom > 1 ? "pan-x pan-y" : "pan-y" }}
                {...gestures}
                {...pannable}
                data-testid="reader-viewport"
              >
                {/* Right to left: the earlier page of a spread is on the right (order only;
                  the text inside keeps its own direction). */}
                <div
                  ref={stage as React.RefObject<HTMLDivElement>}
                  className={`reader-stage ${spread && dir === "rtl" ? "flex-row-reverse" : ""}`}
                  data-testid="reader-pages"
                  data-measured={room.width ? "" : undefined}
                  lang={lang}
                >
                  {pageBox(first)}
                  {spread && first + 1 < count ? pageBox(first + 1) : null}
                </div>
              </div>
            </PageFrame>
            <div className="reader-turns" data-testid="reader-turns">
              {dir === "rtl" ? (
                <>
                  {nextTurn}
                  {previousTurn}
                </>
              ) : (
                <>
                  {previousTurn}
                  {nextTurn}
                </>
              )}
            </div>
          </>
        )}
      </section>
    </>
  );
}
