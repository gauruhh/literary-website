"use client";

import { useEffect, useRef, useState } from "react";
import type { ImagePageEntry, PdfPageEntry } from "@/lib/manga/model";
import { PORTRAIT } from "./pdf-size";

/** Tells the reader whether a page's picture is on the page (loaded or drawn). */
type OnShown = (id: string, shown: boolean) => void;

/*
 * Image and PDF pages of the manga reader. Both load only from /media/<id>, the
 * publication-aware route (visitors: published chapters only; the administrator: drafts too).
 *
 * P7-5 Batch C: a page fills the reader's page box (its 100% width), which the reader scales
 * as a whole (a transform). `shownWidth` is the width on screen at the current zoom, in CSS pixels, so
 * the browser picks a sharp enough image and pdf.js draws at the size actually shown.
 */

/** In place of a page that could not be shown (a lost connection, usually): try it again. */
export function PageFailed({
  text,
  retry,
  onRetry,
}: {
  text: string;
  retry: string;
  onRetry: () => void;
}) {
  return (
    <div className="reader-failed" data-testid="page-failed">
      <p role="alert">{text}</p>
      <button type="button" onClick={onRetry}>
        {retry}
      </button>
    </div>
  );
}

/** An image page: the derived WebP variants, the browser picks the width it needs. */
export function ImagePage({
  page,
  alt,
  failed,
  retry,
  shownWidth,
  onShown,
}: {
  page: ImagePageEntry;
  alt: string;
  failed: string;
  retry: string;
  /** Width on screen (CSS px) at the current zoom; null until the reader has measured. */
  shownWidth: number | null;
  onShown: OnShown;
}) {
  const image = useRef<HTMLImageElement>(null);
  const [broken, setBroken] = useState(false);
  // The server's HTML may have loaded the image, or failed to, before the reader started.
  useEffect(() => {
    const element = image.current;
    if (element?.complete) {
      if (element.naturalWidth > 0) onShown(page.id, true);
      else if (element.currentSrc) setBroken(true);
    }
    return () => onShown(page.id, false);
  }, [page.id, onShown]);
  const largest = page.img[page.img.length - 1]!;
  if (broken) {
    return (
      <div className="relative" style={{ aspectRatio: `${page.w} / ${page.h}` }}>
        <PageFailed text={failed} retry={retry} onRetry={() => setBroken(false)} />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by our own media route
    <img
      ref={image}
      onLoad={() => onShown(page.id, true)}
      onError={() => setBroken(true)}
      src={`/media/${largest.id}`}
      srcSet={page.img.map((variant) => `/media/${variant.id} ${variant.w}w`).join(", ")}
      sizes={shownWidth ? `${shownWidth}px` : "100vw"}
      width={page.w}
      height={page.h}
      alt={alt}
      draggable={false}
      decoding="async"
      loading="lazy"
      className="block h-auto w-full select-none"
      data-testid="manga-image-page"
    />
  );
}

/**
 * A PDF page, drawn on a canvas by pdf.js (loaded on demand). With `nearby` (the scroll layout)
 * it is drawn only while it is near the screen, and its memory is given back when it is far away;
 * its box keeps its size throughout.
 */
export function PdfPage({
  page,
  label,
  loading,
  failed,
  retry,
  shownWidth,
  ratio,
  known,
  nearby = false,
  onSize,
  onShown,
}: {
  page: PdfPageEntry;
  label: string;
  loading: string;
  failed: string;
  retry: string;
  /** Width on screen (CSS px) at the current zoom; null until the reader has measured. */
  shownWidth: number | null;
  /** The page's shape (width / height), or the best guess until it is known. */
  ratio: number;
  /** Whether that shape is the page's own. */
  known: boolean;
  nearby?: boolean;
  /** The page's shape, once known, so the reader can fit it. */
  onSize: (id: string, ratio: number) => void;
  onShown: OnShown;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [close, setClose] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** The canvas holds the complete page (perhaps at another zoom). */
  const drawn = useRef(false);
  // One drawing at a time on the canvas (pdf.js refuses two); a newer size replaces an older.
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const element = box.current;
    if (!nearby || !element) return;
    // Drawn from one screen away, given back beyond three, so small movements change nothing. In
    // full screen the reader itself scrolls, and the distance is measured from it.
    const root = element.closest<HTMLElement>("[data-expanded]");
    const come = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && setClose(true),
      { root, rootMargin: "100% 0px" },
    );
    const leave = new IntersectionObserver(
      (entries) => entries.some((entry) => !entry.isIntersecting) && setClose(false),
      { root, rootMargin: "300% 0px" },
    );
    come.observe(element);
    leave.observe(element);
    return () => {
      come.disconnect();
      leave.disconnect();
    };
  }, [nearby]);

  const active = close || !nearby;
  useEffect(() => {
    const element = box.current;
    const target = canvas.current;
    if (!element || !target || !active) return;
    const width = shownWidth ?? element.clientWidth;
    if (!width) return;
    const stop = new AbortController();
    const { signal } = stop;
    queue.current = queue.current.then(async () => {
      if (signal.aborted) return;
      try {
        const { drawPdfPage, pdfPageSize } = await import("./pdf-render");
        if (!known) {
          // The shape first: it decides the size on screen, so the page is drawn only once.
          const { w, h } = await pdfPageSize(page.pdf, page.n);
          if (!signal.aborted) onSize(page.id, w / h);
          return;
        }
        const keep = drawn.current;
        await drawPdfPage(page.pdf, page.n, target, width, { keep, signal });
        drawn.current = true;
        if (signal.aborted) return;
        setState("ready");
        onShown(page.id, true);
      } catch {
        if (!signal.aborted) setState("error");
      }
    });
    return () => stop.abort();
  }, [active, known, page.id, page.pdf, page.n, shownWidth, attempt, onSize, onShown]);

  // Far from the screen, or gone: the drawing's memory is given back at once.
  useEffect(() => {
    const target = canvas.current;
    if (!active || !target) return;
    return () => {
      drawn.current = false;
      onShown(page.id, false);
      setState("loading");
      queue.current = queue.current.then(() => {
        if (!drawn.current) target.width = target.height = 0;
      });
    };
  }, [active, page.id, onShown]);

  return (
    <div
      ref={box}
      className="reader-pdf-page"
      style={ratio === PORTRAIT ? undefined : { aspectRatio: String(ratio) }}
      data-testid="manga-pdf-page"
      data-state={state}
    >
      <canvas ref={canvas} role="img" aria-label={label} className="block h-auto w-full" />
      {state === "error" ? (
        <PageFailed
          text={failed}
          retry={retry}
          onRetry={() => {
            setState("loading");
            setAttempt((count) => count + 1);
          }}
        />
      ) : state === "loading" ? (
        <p className="absolute inset-0 flex items-center justify-center text-sm opacity-70">
          {loading}
        </p>
      ) : null}
    </div>
  );
}
