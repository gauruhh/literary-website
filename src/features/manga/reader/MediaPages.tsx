"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ImagePageEntry, PdfPageEntry } from "@/lib/manga/model";

/*
 * Image and PDF pages of the manga reader. Both load only from /media/<id>, the
 * publication-aware route (visitors: published chapters only; the administrator: drafts too).
 */

/**
 * How a page sits in the one-page and two-page layouts (P7-5 Batch C): it fits the screen's
 * height at 100% zoom, centred, or (in a spread) against the middle. Null: full width (scroll).
 */
export type PageFit = "center" | "start" | "end";

// The room left for the toolbar and the page counter when a page fits the screen.
const CHROME = "6rem";
// A PDF page's shape is known only once drawn; until then, the usual portrait page.
const PORTRAIT = 1 / Math.SQRT2;

function fitStyle(fit: PageFit | null, ratio: number, zoom: number): CSSProperties | undefined {
  if (!fit) return undefined;
  return {
    maxWidth: `calc((100svh - ${CHROME}) * ${ratio.toFixed(4)} * ${zoom})`,
    marginLeft: fit === "start" ? 0 : "auto",
    marginRight: fit === "end" ? 0 : "auto",
  };
}

/** An image page: the derived WebP variants, the browser picks the width it needs. */
export function ImagePage({
  page,
  alt,
  zoom,
  spread,
  fit = null,
}: {
  page: ImagePageEntry;
  alt: string;
  zoom: number;
  spread: boolean;
  fit?: PageFit | null;
}) {
  const largest = page.img[page.img.length - 1]!;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by our own media route
    <img
      src={`/media/${largest.id}`}
      srcSet={page.img.map((variant) => `/media/${variant.id} ${variant.w}w`).join(", ")}
      sizes={`${Math.round(zoom * (spread ? 50 : 100))}vw`}
      width={page.w}
      height={page.h}
      alt={alt}
      draggable={false}
      decoding="async"
      loading="lazy"
      className="block h-auto w-full select-none"
      style={fitStyle(fit, page.w / page.h, zoom)}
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
  zoom = 1,
  fit = null,
}: {
  page: PdfPageEntry;
  label: string;
  loading: string;
  failed: string;
  zoom?: number;
  fit?: PageFit | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [size, setSize] = useState<{ w: number; h: number } | null>(
    page.w && page.h ? { w: page.w, h: page.h } : null,
  );

  useEffect(() => {
    const element = box.current;
    const target = canvas.current;
    if (!element || !target) return;
    let live = true;
    let drawn = 0;
    const draw = () => {
      const width = element.clientWidth;
      if (!width || Math.abs(width - drawn) < 2) return;
      drawn = width;
      import("./pdf-render")
        .then(({ drawPdfPage }) => drawPdfPage(page.pdf, page.n, target, width))
        .then((size) => {
          if (!live) return;
          setSize({ w: size.w, h: size.h });
          setState("ready");
        })
        .catch(() => live && setState("error"));
    };
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    draw();
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [page.pdf, page.n]);

  return (
    <div
      ref={box}
      className="relative w-full"
      style={{
        ...(size ? { aspectRatio: `${size.w} / ${size.h}` } : {}),
        ...fitStyle(fit, size ? size.w / size.h : PORTRAIT, zoom),
      }}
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
