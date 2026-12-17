"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { ReaderTheme } from "@/lib/manga/css";
import {
  isImagePage,
  isPdfPage,
  pageFileProblems,
  styleFileProblems,
  type MangaPageEntry,
  type PageFile,
  type StyleFile,
} from "@/lib/manga/model";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { READING_END_EVENT } from "@/features/analytics/beacon";
import { Glyph } from "@/components/ui/Glyph";
import { expand, sliders } from "@/components/ui/icon-paths";
import { MangaPage } from "../MangaPage";
import { PageFrame } from "../PageFrame";
import { ImagePage, PdfPage, type PageFit } from "./MediaPages";
import { pickVariant, preloadIndices } from "./preload";

/*
 * The manga reader (Phase 3 M5, plan section 2.3), shared by the admin preview and the public
 * chapter page. All behaviour is ours; nothing from an uploaded file runs.
 *
 * Pages are fetched one by one from /media/<id>, the publication-aware route: visitors get a
 * page only while its chapter is published and public, and the administrator (aal2) also for
 * drafts. Every page and the stylesheet are validated again here before they are rendered,
 * and rendering itself uses only the allow-list (React elements, scoped CSS).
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
  loading: string;
  failed: string;
};

type Mode = "single" | "spread" | "vertical";
type Dir = "ltr" | "rtl";
type ThemeChoice = "system" | ReaderTheme;
type Loaded = PageFile | "error";

const ZOOMS = [1, 1.25, 1.5, 2, 3, 4];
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
function readSettings(key: string): { mode?: Mode; dir?: Dir; theme?: ThemeChoice; page?: number } {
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
    };
  } catch {
    return {};
  }
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));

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
}) {
  const count = pages.length;
  const uid = useId();
  const root = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<Mode>("single");
  const [dir, setDir] = useState<Dir>(defaultDir);
  const [dirChosen, setDirChosen] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>("system");
  const [zoom, setZoom] = useState(1);
  const [wide, setWide] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});
  const [style, setStyle] = useState<StyleFile | null | "error">(null);
  const requested = useRef(new Set<string>());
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
    const wanted = fromHash ? Number(fromHash[1]) - 1 : (saved.page ?? 0);
    setIndex(Math.min(Math.max(wanted, 0), Math.max(count - 1, 0)));
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    const media = window.matchMedia("(min-width: 64rem)");
    const onWide = () => setWide(media.matches);
    onWide();
    media.addEventListener("change", onWide);
    const onHash = () => {
      const match = /^#p-(\d{1,4})$/.exec(window.location.hash);
      if (match) setIndex(Math.min(Math.max(Number(match[1]) - 1, 0), count - 1));
    };
    window.addEventListener("hashchange", onHash);
    const onFullscreen = () => setFullscreen(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      media.removeEventListener("change", onWide);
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
        JSON.stringify({ mode, theme, page: index, ...(dirChosen ? { dirChoice: dir } : {}) }),
      );
    } catch {
      // Storage full or blocked: reading still works.
    }
    const hash = `#p-${index + 1}`;
    if (window.location.hash !== hash) {
      window.history.replaceState(window.history.state, "", hash);
    }
  }, [ready, storageKey, mode, dir, dirChosen, theme, index]);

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
      setIndex(clamped);
      if (mode === "vertical") {
        document.getElementById(`${scope}-p-${clamped + 1}`)?.scrollIntoView({ block: "start" });
      }
    },
    [count, mode, scope],
  );
  const forward = useCallback(() => go(first + step), [go, first, step]);
  const back = useCallback(() => go(first - step), [go, first, step]);
  const zoomBy = useCallback((delta: number) => {
    setZoom((current) => {
      const at = ZOOMS.indexOf(current);
      return ZOOMS[Math.min(Math.max((at < 0 ? 0 : at) + delta, 0), ZOOMS.length - 1)]!;
    });
  }, []);

  // A fitted page is centred in the zoomed area, so zooming keeps it in view (P7-5 Batch C).
  const fitted = mode !== "vertical" && pages[first] !== undefined && !("tree" in pages[first]!);
  useEffect(() => {
    const area = viewport.current;
    if (!fitted || !area) return;
    area.scrollLeft = (area.scrollWidth - area.clientWidth) / 2;
  }, [zoom, fitted]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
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
        "0": () => setZoom(1),
      };
      const action = keys[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dir, mode, forward, back, go, count, zoomBy]);

  /* ── Swipe (one finger, not zoomed) and pinch (two fingers) ───────────────────────── */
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
      const target = Math.min(Math.max(start.zoom * (distance / start.distance), 1), 4);
      setZoom(
        ZOOMS.reduce((best, z) => (Math.abs(z - target) < Math.abs(best - target) ? z : best)),
      );
    }
  };
  const onPointerUp = (event: React.PointerEvent) => {
    const start = gesture.current;
    const wasPinch = pointers.current.size > 1 || (start?.distance ?? 0) > 0;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size > 0) return;
    gesture.current = null;
    if (!start || wasPinch || zoom !== 1 || mode === "vertical") return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const towardsNext = dir === "rtl" ? dx > 0 : dx < 0;
    if (towardsNext) forward();
    else back();
  };

  /* ── Fullscreen ────────────────────────────────────────────────────────────────────── */
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.();
  };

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
    document.getElementById(`${scope}-p-${index + 1}`)?.scrollIntoView({ block: "start" });
    return () => {
      near.disconnect();
      reading.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- index only matters when entering vertical mode
  }, [ready, mode, pages, load, scope]);

  const forced: ReaderTheme | undefined = theme === "system" ? undefined : theme;
  const styleFile = style === "error" ? null : style;
  const styleReady = !styleId || style !== null;

  // P7-5 Batch C: in the one-page and two-page layouts an image or PDF page fits the screen's
  // height at 100% (the whole page in view); zoom enlarges it from there. Scroll keeps the full
  // width. In a spread the two pages meet in the middle.
  const fitFor = (i: number): PageFit | null => {
    if (mode === "vertical") return null;
    if (!spread) return "center";
    const earlier = i === first;
    return earlier !== (dir === "rtl") ? "end" : "start";
  };

  const renderPage = (i: number): ReactNode => {
    const page = pages[i];
    if (!page) return null;
    const label = fill(labels.counter, { page: digits(i + 1), total: digits(count) });
    if (isImagePage(page)) {
      const alt =
        (locale === "ne" ? page.alt.ne || page.alt.en : page.alt.en || page.alt.ne) || label;
      return <ImagePage page={page} alt={alt} zoom={zoom} spread={spread} fit={fitFor(i)} />;
    }
    if (isPdfPage(page)) {
      return (
        <PdfPage
          page={page}
          label={label}
          loading={labels.loading}
          failed={labels.failed}
          zoom={zoom}
          fit={fitFor(i)}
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
  const themeClass =
    theme === "dark" ? "bg-ink text-paper" : theme === "light" ? "bg-paper text-ink" : "";

  if (count === 0) return null;
  return (
    <section
      ref={root}
      aria-label={labels.region}
      className={`space-y-3 ${themeClass} ${fullscreen ? "overflow-auto p-4" : ""}`}
      data-testid="manga-reader"
      data-mode={spread ? "spread" : mode === "spread" ? "single" : mode}
      data-dir={dir}
      data-theme={theme}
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
              disabled={zoom <= 1}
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
              onClick={() => setZoom(1)}
              data-testid="zoom-level"
            >
              {digits(Math.round(zoom * 100))}%
            </button>
            <button
              type="button"
              className={button}
              aria-label={labels.zoomIn}
              disabled={zoom >= 4}
              onClick={() => zoomBy(1)}
            >
              <span aria-hidden="true">+</span>
            </button>
          </div>
          <button type="button" className={button} onClick={toggleFullscreen}>
            <Glyph d={expand} />
            {fullscreen ? labels.exitFullscreen : labels.fullscreen}
          </button>
        </div>
      </div>

      <div
        ref={viewport}
        className="overflow-x-auto"
        style={{ touchAction: zoom === 1 ? "pan-y" : "pan-x pan-y" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId);
          gesture.current = null;
        }}
        data-testid="reader-viewport"
      >
        <div style={{ width: `${zoom * 100}%` }} lang={lang}>
          {mode === "vertical" ? (
            <ol className="space-y-4" data-testid="reader-pages">
              {pages.map((page, i) => (
                <li
                  key={page.id}
                  id={`${scope}-p-${i + 1}`}
                  data-reader-page=""
                  data-index={i}
                  className="scroll-mt-4"
                >
                  {renderPage(i)}
                </li>
              ))}
            </ol>
          ) : (
            <PageFrame
              index={first}
              count={count}
              previous={{ onClick: back, disabled: first <= 0 }}
              next={{ onClick: forward, disabled: first + step > count - 1 }}
              labels={{ previous: labels.previous, next: labels.next, counter }}
              dir={dir}
            >
              {/* Right to left: the earlier page of a spread is on the right (order only;
                  the text inside keeps its own direction). */}
              <div
                className={spread ? "grid grid-cols-2 items-start gap-2" : ""}
                data-testid="reader-pages"
              >
                <div
                  data-reader-page=""
                  data-index={first}
                  className={spread && dir === "rtl" ? "order-2" : undefined}
                >
                  {renderPage(first)}
                </div>
                {spread && first + 1 < count ? (
                  <div
                    data-reader-page=""
                    data-index={first + 1}
                    className={dir === "rtl" ? "order-1" : undefined}
                  >
                    {renderPage(first + 1)}
                  </div>
                ) : null}
              </div>
            </PageFrame>
          )}
        </div>
      </div>
    </section>
  );
}
