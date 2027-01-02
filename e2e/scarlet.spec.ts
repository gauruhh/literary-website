import { expect, test } from "@playwright/test";

/**
 * The bright scarlet on interactive elements (owner, 2026-12-28; DESIGN.md section 2). Every link,
 * button and icon of a page is shown at once as if hovered (`--tint: 100%`), and its colour is
 * measured against what is really behind it: 4.5:1 for text, 3:1 for icons and text from 24 px.
 */
const PAGES = [
  "/en",
  "/ne",
  "/en/poetry",
  "/en/collections",
  "/en/search?q=x",
  "/en/about",
  "/en/privacy",
  "/en/help",
  "/en/help/request",
  "/en/account/sign-in",
  "/en/account/sign-up",
  "/en/no-such-page-scarlet",
];

for (const theme of ["light", "dark"] as const) {
  test(`every interactive element is readable in scarlet (${theme})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    let seen = 0;
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator(".site-header")).toHaveAttribute("data-returning", "shown");
      const { faint, count } = await page.evaluate(() => {
        document.documentElement.style.setProperty("--tint", "100%");
        const canvas = document.createElement("canvas").getContext("2d", {
          willReadFrequently: true,
        })!;
        const rgba = (colour: string) => {
          canvas.clearRect(0, 0, 1, 1);
          canvas.fillStyle = colour;
          canvas.fillRect(0, 0, 1, 1);
          return [...canvas.getImageData(0, 0, 1, 1).data] as [number, number, number, number];
        };
        const behind = (element: Element | null): number[] => {
          if (!element) return [255, 255, 255];
          const [r, g, b, a] = rgba(getComputedStyle(element).backgroundColor);
          if (a === 255) return [r, g, b];
          const under = a === 0 ? null : behind(element.parentElement);
          return under
            ? [r, g, b].map((v, i) => (v * a + under[i]! * (255 - a)) / 255)
            : behind(element.parentElement);
        };
        const luminance = (colour: number[]) => {
          const [r, g, b] = colour.map((v) =>
            v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
          ) as [number, number, number];
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const faint: string[] = [];
        let count = 0;
        for (const element of document.querySelectorAll("a, a *, button, button *, summary *")) {
          const icon = element.tagName === "svg";
          const text = [...element.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim());
          const hidden = element.getBoundingClientRect().width <= 1; // for screen readers only
          if ((!icon && !text) || hidden || !element.checkVisibility()) continue;
          const style = getComputedStyle(element);
          const colour = rgba(style.color).slice(0, 3);
          if (!(colour[0]! > 150 && colour[1]! < 110 && colour[2]! < 120)) continue; // not scarlet
          const [low, high] = [luminance(colour), luminance(behind(element))].sort(
            (x, y) => x - y,
          ) as [number, number];
          const ratio = (high + 0.05) / (low + 0.05);
          count += 1;
          if (ratio < (icon || parseFloat(style.fontSize) >= 24 ? 3 : 4.5))
            faint.push(`${element.outerHTML.slice(0, 80)} ${ratio.toFixed(2)}`);
        }
        return { faint, count };
      });
      expect(faint, path).toEqual([]);
      seen += count;
    }
    expect(seen).toBeGreaterThan(100);
  });
}
