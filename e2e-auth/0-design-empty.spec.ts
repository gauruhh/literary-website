import { test } from "@playwright/test";
import { baselineOnly, captureBaseline } from "./design-baseline";

/**
 * Phase 7 P7-0, design-review workflow only (DESIGN_BASELINE=1): the empty states of the
 * current site, captured first, before any other spec publishes a placeholder work.
 */
test("P7-0: empty catalogue, listings and search before anything is published", async ({
  browser,
}) => {
  baselineOnly();
  await captureBaseline(browser, "empty-home", "/ne");
  await captureBaseline(browser, "empty-poetry", "/ne/poetry");
  await captureBaseline(browser, "empty-manga", "/ne/manga");
  await captureBaseline(browser, "empty-search", "/ne/search");
});
