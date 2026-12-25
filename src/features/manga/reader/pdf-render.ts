"use client";

/*
 * Draws one page of a published (or, for the administrator, draft) PDF on a canvas, for the
 * manga reader (Phase 3 M5, plan 2.1). Loaded only by dynamic import when a PDF page is shown,
 * so pdf.js never reaches readers of other works.
 *
 * The file comes from /media/<id>: the served copy of a PDF that passed the upload checks
 * (no JavaScript, actions, attachments, XFA or multimedia; src/lib/media/pdf/inspect-core.mjs).
 * Here pdf.js only draws: no text or annotation layer (links are not active), no scripting
 * (pdf.sandbox is never loaded), no font, CMap or ICC URLs (nothing else is fetched), and the
 * parsing runs in pdf.js's own worker from our bundle (CSP worker-src 'self').
 *
 * P7-6 A (owner, 2026-12-25): a redraw at another zoom is made beside the page and put in its place
 * when complete, so the page never disappears; a drawing the reader has moved on from is stopped;
 * the next page can be drawn ahead; the size is bounded (pdf-size.ts).
 */
import { AnnotationMode, GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";
import { drawingScale } from "./pdf-size";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

const documents = new Map<string, Promise<PDFDocumentProxy>>();

function open(id: string): Promise<PDFDocumentProxy> {
  let task = documents.get(id);
  if (!task) {
    task = getDocument({
      url: `/media/${id}`,
      withCredentials: true,
      disableFontFace: true,
      useSystemFonts: false,
      enableXfa: false,
      stopAtErrors: true,
    }).promise;
    task.catch(() => documents.delete(id));
    documents.set(id, task);
  }
  return task;
}

const sizeOf = (page: PDFPageProxy) => {
  const { width, height } = page.getViewport({ scale: 1 });
  return { w: width, h: height };
};

/** Page size in PDF points (for the page's shape before drawing). */
export async function pdfPageSize(id: string, n: number): Promise<{ w: number; h: number }> {
  return sizeOf(await (await open(id)).getPage(n));
}

/** Frees a canvas's pixels at once, without waiting for the browser to collect it. */
export function clearCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

async function render(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  scale: number,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const viewport = page.getViewport({ scale });
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const task: RenderTask = page.render({
    canvas,
    viewport,
    annotationMode: AnnotationMode.DISABLE,
  });
  const stop = () => task.cancel();
  signal.addEventListener("abort", stop, { once: true });
  try {
    await task.promise;
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

/** The next view, drawn ahead (at most its two pages). */
const ahead = new Map<string, HTMLCanvasElement>();
const AHEAD_MAX = 2;
const keyOf = (id: string, n: number, scale: number) => `${id}:${n}:${scale.toFixed(3)}`;

function forget(key: string) {
  const canvas = ahead.get(key);
  if (canvas) clearCanvas(canvas);
  ahead.delete(key);
}

/** Forgets every page drawn ahead (the reader is closed). */
export function forgetAhead() {
  for (const key of [...ahead.keys()]) forget(key);
}

/** Draws a page ahead at the size it will be shown; drawPdfPage then only copies it. */
export async function preparePdfPage(
  id: string,
  n: number,
  cssWidth: number,
  signal: AbortSignal,
): Promise<void> {
  const page = await (await open(id)).getPage(n);
  const scale = drawingScale(sizeOf(page), cssWidth, window.devicePixelRatio);
  const key = keyOf(id, n, scale);
  if (ahead.has(key)) return;
  const canvas = document.createElement("canvas");
  try {
    await render(page, canvas, scale, signal);
  } catch (error) {
    clearCanvas(canvas);
    throw error;
  }
  while (ahead.size >= AHEAD_MAX) forget(ahead.keys().next().value!);
  ahead.set(key, canvas);
}

function copy(from: HTMLCanvasElement, to: HTMLCanvasElement) {
  to.width = from.width;
  to.height = from.height;
  to.getContext("2d", { alpha: false })?.drawImage(from, 0, 0);
}

/**
 * Draws page `n` at `cssWidth` CSS pixels wide (sharp on high-density screens). A canvas that
 * already shows the page (`keep`) keeps it until the new drawing is complete.
 */
export async function drawPdfPage(
  id: string,
  n: number,
  canvas: HTMLCanvasElement,
  cssWidth: number,
  { keep, signal }: { keep: boolean; signal: AbortSignal },
): Promise<void> {
  const page = await (await open(id)).getPage(n);
  signal.throwIfAborted();
  const scale = drawingScale(sizeOf(page), cssWidth, window.devicePixelRatio);
  const key = keyOf(id, n, scale);
  const drawn = ahead.get(key);
  if (drawn) {
    copy(drawn, canvas);
    forget(key);
  } else if (keep) {
    const beside = document.createElement("canvas");
    try {
      await render(page, beside, scale, signal);
      copy(beside, canvas);
    } finally {
      clearCanvas(beside);
    }
  } else await render(page, canvas, scale, signal);
}
