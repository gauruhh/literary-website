import "server-only";
import path from "node:path";
import { mediaLimits, processingLimits } from "@/config/media";
import type { PdfInspection } from "./inspect-core.mjs";
import { runPdfWorker } from "./run";

/*
 * The worker file is loaded at run time, outside the Next.js bundle. It and pdf.js are copied
 * into the deployment by `outputFileTracingIncludes` in next.config.ts; the build check
 * (scripts/check-media-trace.mjs) fails if they are missing from the server output.
 */
const WORKER_FILE = path.join(process.cwd(), "src", "lib", "media", "pdf", "worker.mjs");

/** Validates a PDF in an isolated worker thread with the configured limits. */
export function inspectPdfIsolated(bytes: Uint8Array): Promise<PdfInspection> {
  return runPdfWorker(WORKER_FILE, bytes, {
    maxPages: mediaLimits.pdf.maxPages,
    timeoutMs: processingLimits.pdfTimeoutMs,
    heapMb: processingLimits.pdfWorkerHeapMb,
  });
}
