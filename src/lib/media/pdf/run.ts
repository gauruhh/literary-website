import { Worker } from "node:worker_threads";
import type { PdfInspection } from "./inspect-core.mjs";

/**
 * Runs the PDF inspection (inspect-core.mjs) in a worker thread with a heap limit and a
 * deadline. Whatever happens inside, this resolves: a crash or a parse error is "malformed",
 * running out of memory is "too_complex", and the deadline is "timeout" (the thread is
 * terminated, so CPU use stops too).
 */
export function runPdfWorker(
  workerFile: string,
  bytes: Uint8Array,
  options: { maxPages: number; timeoutMs: number; heapMb: number },
): Promise<PdfInspection> {
  // A fresh copy with its own memory (a Node Buffer may share a pool that cannot be moved).
  const copy = new Uint8Array(bytes);
  return new Promise((resolve) => {
    let settled = false;
    const worker = new Worker(workerFile, {
      workerData: { data: copy.buffer, maxPages: options.maxPages },
      transferList: [copy.buffer],
      resourceLimits: {
        maxOldGenerationSizeMb: options.heapMb,
        maxYoungGenerationSizeMb: 32,
        stackSizeMb: 4,
      },
      // The worker's console output (pdf.js warnings) is discarded.
      stdout: true,
      stderr: true,
    });
    worker.stdout.resume();
    worker.stderr.resume();
    const finish = (result: PdfInspection) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, reason: "timeout" }), options.timeoutMs);
    worker.once("message", (result: PdfInspection) => finish(result));
    worker.once("error", (error: NodeJS.ErrnoException) =>
      finish({
        ok: false,
        reason: error.code === "ERR_WORKER_OUT_OF_MEMORY" ? "too_complex" : "malformed",
      }),
    );
    worker.once("exit", () => finish({ ok: false, reason: "malformed" }));
  });
}
