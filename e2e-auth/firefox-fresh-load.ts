import { test, type Page } from "@playwright/test";

/**
 * WORKAROUND, not a fix (owner, 2026-12-26), for Firefox findings 7 and 13
 * (docs/security/phase-5-review.md): Playwright's Firefox crashes its page when an accessibility
 * scan runs on a page reached without a full load, or when the page then moves on without one.
 * In Firefox only, a page is loaded afresh before its scan and again after it; nothing is
 * skipped and every assertion stays. The original failing steps are kept, and fail, in
 * firefox-diagnostics.spec.ts. A pass with this workaround closes neither finding.
 */
export async function freshLoadInFirefox(page: Page) {
  if (test.info().project.name === "firefox") await page.reload();
}
