import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** NFR-03: zero serious/critical axe violations on every template, both themes, both locales. */
const PAGES = [
  "/ne",
  "/en",
  "/ne/poetry",
  "/en/poetry",
  "/ne/stories",
  "/en/writings",
  "/ne/manga",
  "/en/manga",
  "/ne/collections",
  "/en/collections",
  "/ne/latest",
  "/en/latest?show=poetry",
  "/ne/search",
  "/en/search",
  "/en/missing",
];

for (const theme of ["light", "dark"] as const) {
  for (const path of PAGES) {
    test(`${path} (${theme}) has no serious accessibility violations`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      // Let colour transitions settle so contrast is measured on final colours.
      await page.waitForFunction(() => document.getAnimations().length === 0);

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(
        serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
      ).toEqual([]);
    });
  }
}

/*
 * OI-09, automated part: the structure a screen reader announces and navigates by. This does
 * not replace listening with NVDA and TalkBack (see the Phase 4 report); it guards what such a
 * pass relies on: landmarks with names, one h1, no skipped heading levels, the page language.
 */
test.describe("screen-reader structure (OI-09)", () => {
  for (const path of PAGES) {
    test(`${path}: landmarks, headings and language`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      const locale = path.slice(1, 3);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);

      await expect(page.getByRole("banner")).toHaveCount(1);
      await expect(page.getByRole("main")).toHaveCount(1);
      await expect(page.getByRole("contentinfo")).toHaveCount(1);
      // Every navigation landmark has a name, so a screen reader can tell them apart.
      const navs = page.getByRole("navigation");
      for (let i = 0; i < (await navs.count()); i += 1) {
        expect(
          await navs.nth(i).getAttribute("aria-label"),
          `${path} navigation ${i}`,
        ).toBeTruthy();
      }

      const levels = await page
        .locator("h1, h2, h3, h4, h5, h6")
        .evaluateAll((headings) =>
          headings
            .filter(
              (h) => (h as HTMLElement).offsetParent !== null || h.closest("[hidden]") === null,
            )
            .map((h) => Number(h.tagName[1])),
        );
      expect(
        levels.filter((level) => level === 1),
        `${path}: one h1`,
      ).toHaveLength(1);
      for (let i = 1; i < levels.length; i += 1) {
        expect(
          levels[i]! - levels[i - 1]!,
          `${path}: no skipped heading level`,
        ).toBeLessThanOrEqual(1);
      }

      // The skip link is the first focusable element and leads to the main content.
      await page.keyboard.press("Tab");
      await expect(page.locator(":focus")).toHaveAttribute("href", "#content");
    });
  }
});
