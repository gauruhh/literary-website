"use client";

import { useEffect, useRef, useState } from "react";
import type { ImagePageEntry, PdfPageEntry } from "@/lib/manga/model";

/*
 * Image and PDF pages of the manga reader. Both load only from /media/<id>, the
 * publication-aware route (visitors: published chapters only; the administrator: drafts too).
 */

/** An image page: the derived WebP variants, the browser picks the width it needs. */
export function ImagePage({
  page,
  alt,
  zoom,
  spread,
}: {
  page: ImagePageEntry;
  alt: string;
  zoom: number;
  spread: boolean;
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
}: {
  page: PdfPageEntry;
  label: string;
  loading: string;
  failed: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [ratio, setRatio] = useState<string | undefined>(
    page.w && page.h ? `${page.w} / ${page.h}` : undefined,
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
          setRatio(`${size.w} / ${size.h}`);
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
      style={ratio ? { aspectRatio: ratio } : undefined}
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
