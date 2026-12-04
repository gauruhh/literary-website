// @ts-check
/*
 * Worker-thread entry for PDF validation (src/lib/media/pdf/run.ts starts it). Runs outside the
 * Next.js bundle with its own heap limit, and is terminated if it takes too long, so a hostile
 * or pathological PDF cannot block or exhaust the server process.
 */
import { parentPort, workerData } from "node:worker_threads";
import { inspectPdf } from "./inspect-core.mjs";

const { data, maxPages } = /** @type {{ data: ArrayBuffer, maxPages: number }} */ (workerData);
let result;
try {
  result = await inspectPdf(new Uint8Array(data), { maxPages });
} catch {
  result = { ok: false, reason: "malformed" };
}
parentPort?.postMessage(result);
