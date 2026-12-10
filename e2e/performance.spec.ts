import { expect, test } from "@playwright/test";
import { describeMeasure, measure, V1_LIMITS } from "./support/performance";

/*
 * Phase 4 R6 performance limits on the pages that need no database: home and a listing, in
 * Nepali and English. The reading pages (poem, chapter, manga, PDF) are measured in the Admin
 * auth suite, which has published placeholder works. Mobile viewport, Slow 4G and 4x CPU;
 * Chromium only (the DevTools protocol). Limits: e2e/support/performance.ts.
 */
test.describe("performance limits (Phase 4 R6)", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "DevTools throttling: Chromium only");
  test.use({ viewport: { width: 412, height: 823 } });

  for (const path of ["/ne", "/en", "/ne/poetry", "/en/stories"]) {
    test(`${path} stays within the V1 limits`, async ({ page }, testInfo) => {
      const result = await measure(page, path);
      await testInfo.attach("measure", {
        body: JSON.stringify(result, null, 2),
        contentType: "application/json",
      });
      process.stdout.write(`${describeMeasure(path, result)}
`);
      expect(result.lcpMs, "LCP").toBeLessThanOrEqual(V1_LIMITS.lcpMs);
      expect(result.cls, "CLS").toBeLessThanOrEqual(V1_LIMITS.cls);
      expect(result.jsKb, "initial JS (KB, compressed)").toBeLessThanOrEqual(V1_LIMITS.jsKb);
      expect(result.fontKb, "fonts (KB, compressed)").toBeLessThanOrEqual(V1_LIMITS.fontKb);
      expect(result.lazyChunks, "no PDF viewer code on a listing").toEqual([]);
    });
  }
});
