"use client";

import { useEffect, useRef, useState } from "react";
import type { ImagePageEntry, PdfPageEntry } from "@/lib/manga/model";

/*
 * Image and PDF pages of the manga reader. Both load only from /media/<id>, the
 * publication-aware route (visitors: published chapters only; the administrator: drafts too).
 *
 * P7-5 Batch C: a page fills the reader's page box (its 100% width), which the reader scales
 * as a whole (a transform). `shownWidth` is the width on screen at the current zoom, in CSS pixels, so
 * the browser picks a sharp enough image and pdf.js draws at the size actually shown.
 */

/** An image page: the derived WebP variants, the browser picks the width it needs. */
export function ImagePage({
  page,
  alt,
  shownWidth,
}: {
  page: ImagePageEntry;
  alt: string;
  /** Width on screen (CSS px) at the current zoom; null until the reader has measured. */
  shownWidth: number | null;
}) {
  const largest = page.img[page.img.length - 1]!;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by our own media route
    <img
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

/** A PDF page, drawn on a canvas by pdf.js (loaded on demand). */
export function PdfPage({
  page,
  label,
  loading,
  failed,
  shownWidth,
  onSize,
}: {
  page: PdfPageEntry;
  label: string;
  loading: string;
  failed: string;
  /** Width on screen (CSS px) at the current zoom; null until the reader has measured. */
  shownWidth: number | null;
  /** The page's shape (width / height), once known, so the reader can fit it. */
  onSize?: (id: string, ratio: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [size, setSize] = useState<{ w: number; h: number } | null>(
    page.w && page.h ? { w: page.w, h: page.h } : null,
  );
  // One drawing at a time on the canvas (pdf.js refuses two); a newer size replaces an older.
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const element = box.current;
    const target = canvas.current;
    if (!element || !target) return;
    let live = true;
    const width = shownWidth ?? element.clientWidth;
    if (!width) return;
    queue.current = queue.current
      .then(async () => {
        if (!live) return;
        const { drawPdfPage } = await import("./pdf-render");
        const base = await drawPdfPage(page.pdf, page.n, target, width);
        if (!live) return;
        setSize({ w: base.w, h: base.h });
        onSize?.(page.id, base.w / base.h);
        setState("ready");
      })
      .catch(() => {
        if (live) setState("error");
      });
    return () => {
      live = false;
    };
  }, [page.id, page.pdf, page.n, shownWidth, onSize]);

  return (
    <div
      ref={box}
      className="relative w-full"
      style={size ? { aspectRatio: `${size.w} / ${size.h}` } : { minHeight: "16rem" }}
      data-testid="manga-pdf-page"
      data-state={state}
    >
      <canvas ref={canvas} role="img" aria-label={label} className="block h-auto w-full" />
      {state !== "ready" ? (
        <p
          role={state === "error" ? "alert" : undefined}
          className="absolute inset-0 flex min-h-64 items-center justify-center text-sm opacity-70"
        >
          {state === "error" ? failed : loading}
        </p>
      ) : null}
    </div>
  );
}
