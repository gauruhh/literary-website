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
