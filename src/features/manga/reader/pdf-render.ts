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
 */
import { AnnotationMode, GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";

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

/** Page size in PDF points (for the aspect ratio before drawing). */
export async function pdfPageSize(id: string, n: number): Promise<{ w: number; h: number }> {
  const page = await (await open(id)).getPage(n);
  const viewport = page.getViewport({ scale: 1 });
  return { w: viewport.width, h: viewport.height };
}

/** Draws page `n` at `cssWidth` CSS pixels wide (sharp on high-density screens). */
export async function drawPdfPage(
  id: string,
  n: number,
  canvas: HTMLCanvasElement,
  cssWidth: number,
): Promise<{ w: number; h: number }> {
  const page = await (await open(id)).getPage(n);
  const base = page.getViewport({ scale: 1 });
  const ratio = Math.min(window.devicePixelRatio || 1, 3);
  const scale = Math.min((cssWidth * ratio) / base.width, 8);
  const viewport = page.getViewport({ scale });
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({
    canvas,
    viewport,
    annotationMode: AnnotationMode.DISABLE,
  }).promise;
  return { w: base.width, h: base.height };
}
