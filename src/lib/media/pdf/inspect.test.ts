import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildPdf, hostilePdfs } from "../../../../tests/support/media-fixtures";
import { inspectPdf } from "./inspect-core.mjs";
import { runPdfWorker } from "./run";

/* Fabricated PDFs only (tests/support/media-fixtures.ts). */

const limits = { maxPages: 500 };

describe("inspectPdf: structure and page count", { timeout: 30_000 }, () => {
  it("accepts a plain document and counts its pages", async () => {
    expect(await inspectPdf(buildPdf({ pages: 3 }), limits)).toEqual({
      ok: true,
      pages: 3,
      links: 0,
    });
  });

  it("accepts exactly the page limit and refuses one more", async () => {
    expect(await inspectPdf(buildPdf({ pages: 500 }), limits)).toMatchObject({
      ok: true,
      pages: 500,
    });
    expect(await inspectPdf(buildPdf({ pages: 501 }), limits)).toEqual({
      ok: false,
      reason: "too_many_pages",
      pages: 501,
    });
  });

  it("ignores a false page count: pdf.js walks the real page tree", async () => {
    // A huge declared /Count does not make pdf.js do any work for pages that do not exist,
    // and the count reported (and stored) is the real one.
    const started = performance.now();
    expect(await inspectPdf(buildPdf({ pages: 1, declaredCount: 1_000_000_000 }), limits)).toEqual({
      ok: true,
      pages: 1,
      links: 0,
    });
    expect(await inspectPdf(buildPdf({ pages: 2, declaredCount: 5 }), limits)).toEqual({
      ok: true,
      pages: 2,
      links: 0,
    });
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  it("refuses truncated and garbage files", async () => {
    expect(await inspectPdf(hostilePdfs.truncated(), limits)).toEqual({
      ok: false,
      reason: "malformed",
    });
    expect(await inspectPdf(hostilePdfs.garbage(), limits)).toEqual({
      ok: false,
      reason: "malformed",
    });
    expect(await inspectPdf(Buffer.from("<html><script>x</script></html>"), limits)).toEqual({
      ok: false,
      reason: "malformed",
    });
  });

  it("does not change the bytes it is given", async () => {
    const pdf = buildPdf({ pages: 2 });
    const copy = Buffer.from(pdf);
    await inspectPdf(pdf, limits);
    expect(pdf.equals(copy)).toBe(true);
  });
});

describe("inspectPdf: active content and encryption are refused", { timeout: 30_000 }, () => {
  it.each([
    ["openActionJavaScript", "javascript"],
    ["namedJavaScript", "javascript"],
    ["formJavaScript", "javascript"],
    ["launchAction", "actions"],
    ["javascriptUri", "actions"],
    ["embeddedFile", "attachments"],
    ["attachmentAnnotation", "attachments"],
    ["xfa", "xfa"],
    ["encrypted", "encrypted"],
  ] as const)("%s → %s", async (name, reason) => {
    expect(await inspectPdf(hostilePdfs[name](), limits)).toMatchObject({ ok: false, reason });
  });

  it("accepts ordinary web links and counts them", async () => {
    expect(await inspectPdf(hostilePdfs.webLink(), limits)).toEqual({
      ok: true,
      pages: 1,
      links: 1,
    });
  });

  it("catches active-content names the parser does not report (second layer)", async () => {
    const pdf = buildPdf({
      catalog: "/Extra 100 0 R",
      objects: { 100: "<< /S /SubmitForm /F (https://example.org/placeholder) >>" },
    });
    expect(await inspectPdf(pdf, limits)).toEqual({ ok: false, reason: "active_content" });
  });
});

describe("runPdfWorker: isolation, deadline", { timeout: 60_000 }, () => {
  const workerFile = fileURLToPath(new URL("./worker.mjs", import.meta.url));
  const options = { maxPages: 500, timeoutMs: 30_000, heapMb: 256 };

  it("inspects in a worker thread", async () => {
    expect(await runPdfWorker(workerFile, buildPdf({ pages: 4 }), options)).toEqual({
      ok: true,
      pages: 4,
      links: 0,
    });
    expect(await runPdfWorker(workerFile, hostilePdfs.openActionJavaScript(), options)).toEqual({
      ok: false,
      reason: "javascript",
    });
  });

  it("stops at the deadline and terminates the thread", async () => {
    const started = performance.now();
    expect(
      await runPdfWorker(workerFile, buildPdf({ pages: 500 }), { ...options, timeoutMs: 1 }),
    ).toEqual({ ok: false, reason: "timeout" });
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  it("reports a crashed or missing worker as malformed, never throws", async () => {
    const missing = fileURLToPath(new URL("./no-such-worker.mjs", import.meta.url));
    expect(await runPdfWorker(missing, buildPdf(), options)).toEqual({
      ok: false,
      reason: "malformed",
    });
  });
});
