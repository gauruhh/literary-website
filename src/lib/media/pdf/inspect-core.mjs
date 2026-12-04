// @ts-check
/*
 * PDF validation (Phase 3 M5 checkpoint 2). Plain JavaScript because it runs in a Node worker
 * thread outside the Next.js bundle (worker.mjs); types: inspect-core.d.mts.
 *
 * PDF.js (pdfjs-dist, legacy Node build) parses the document structure. It never runs scripts
 * (scripting is a viewer feature that is never loaded here), fetches nothing (no font, CMap,
 * ICC or WASM URLs are given; data is passed in memory), uses no eval (removed in pdf.js 6)
 * and renders nothing. ESLint forbids importing pdfjs-dist anywhere else.
 *
 * Policy (owner requirement 4; proposal section 4):
 * - malformed, truncated, or not a PDF            → refused
 * - encrypted (password or permission restrictions) → refused
 * - JavaScript anywhere (document, pages, forms)   → refused
 * - Launch, remote GoTo, SubmitForm, ImportData, other non-web links → refused
 * - attachments (embedded files, file-attachment annotations) → refused
 * - XFA forms, multimedia (sound, movie, screen, 3D, RichMedia) → refused
 * - an automatic action when the document opens (other than going to a page) → refused
 * - ordinary https/http/mailto links               → accepted, counted and reported
 */
import * as pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.mjs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

// Parse on this thread (already an isolated worker thread) instead of loading another worker.
/** @type {any} */ (globalThis).pdfjsWorker = pdfjsWorker;

/** Annotation types (pdf.js AnnotationType) that carry files or multimedia. */
const FILE_ATTACHMENT = 17;
const MULTIMEDIA = new Set([18 /* sound */, 19 /* movie */, 21 /* screen */, 25 /* 3D */]);

/**
 * PDF names of active content, looked for in the raw bytes as a second layer (names inside
 * compressed object streams are only visible to the parser checks above).
 */
const ACTIVE_NAMES =
  /\/(JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA|SubmitForm|ImportData|GoToE|GoToR|Sound|Movie|Rendition)(?![A-Za-z0-9])/;

const WEB_LINK = /^(https?:|mailto:)/i;

/**
 * @param {Uint8Array} data
 * @param {{ maxPages: number }} limits
 * @returns {Promise<import("./inspect-core.d.mts").PdfInspection>}
 */
export async function inspectPdf(data, limits) {
  const text = Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString("latin1");
  if (!text.startsWith("%PDF-")) return { ok: false, reason: "malformed" };
  // A complete file ends with %%EOF (allowing trailing whitespace or a few stray bytes).
  if (!text.slice(-1024).includes("%%EOF")) return { ok: false, reason: "malformed" };
  if (/\/Encrypt(?![A-Za-z0-9])/.test(text)) return { ok: false, reason: "encrypted" };

  const task = getDocument({
    // A plain Uint8Array copy: pdf.js refuses Node Buffers and may detach what it is given.
    data: new Uint8Array(data),
    stopAtErrors: true,
    disableFontFace: true,
    useSystemFonts: false,
    enableXfa: false,
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
    useWasm: false,
    useWorkerFetch: false,
    disableAutoFetch: true,
    disableStream: true,
    disableRange: true,
    verbosity: 0,
  });
  /** @type {import("pdfjs-dist").PDFDocumentProxy} */
  let doc;
  try {
    doc = await task.promise;
  } catch (error) {
    await task.destroy();
    const name = error && typeof error === "object" && "name" in error ? error.name : "";
    return { ok: false, reason: name === "PasswordException" ? "encrypted" : "malformed" };
  }

  try {
    const pages = doc.numPages;
    if (!Number.isInteger(pages) || pages < 1) return { ok: false, reason: "malformed" };
    if (pages > limits.maxPages) return { ok: false, reason: "too_many_pages", pages };

    if ((await doc.getPermissions()) !== null) return { ok: false, reason: "encrypted" };

    const meta = /** @type {{ info?: Record<string, unknown> }} */ (await doc.getMetadata());
    if (doc.isPureXfa || meta.info?.IsXFAPresent) return { ok: false, reason: "xfa" };

    const js = await doc.getJSActions();
    if ((js && js.size > 0) || (await doc.hasJSActions())) {
      return { ok: false, reason: "javascript" };
    }
    const attachments = await doc.getAttachments();
    if (attachments && attachments.size > 0) return { ok: false, reason: "attachments" };

    const openAction = await doc.getOpenAction();
    if (openAction && openAction.get?.("action")) return { ok: false, reason: "actions" };

    let links = 0;
    for (let number = 1; number <= pages; number += 1) {
      const page = await doc.getPage(number);
      const annotations = await page.getAnnotations({ intent: "display" });
      for (const annotation of annotations) {
        if (annotation.annotationType === FILE_ATTACHMENT || annotation.attachment) {
          return { ok: false, reason: "attachments" };
        }
        if (MULTIMEDIA.has(annotation.annotationType)) return { ok: false, reason: "multimedia" };
        if (annotation.actions && Object.keys(annotation.actions).length > 0) {
          return { ok: false, reason: "javascript" };
        }
        const target = annotation.url ?? annotation.unsafeUrl;
        if (typeof target === "string") {
          if (!WEB_LINK.test(target)) return { ok: false, reason: "actions" };
          links += 1;
        }
      }
      page.cleanup();
    }

    // Second layer: active-content names anywhere in the uncompressed bytes.
    if (ACTIVE_NAMES.test(text)) return { ok: false, reason: "active_content" };

    return { ok: true, pages, links };
  } catch (error) {
    if (process.env.PDF_INSPECT_DEBUG) console.error(error);
    return { ok: false, reason: "malformed" };
  } finally {
    await task.destroy();
  }
}
