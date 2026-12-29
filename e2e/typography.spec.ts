import { expect, test } from "@playwright/test";

/**
 * One typography for the whole site (owner, 2026-12-28; DESIGN.md section 3). On every page, in
 * both languages:
 * - every text takes one of the two approved stacks: Gelasio with Noto Serif Devanagari for
 *   headings and sentences, the interface letter (with the same Devanagari) for labels and buttons;
 *   nothing falls back to a browser's own font for buttons, fields or dialogs;
 * - headings and sentences are set in the first, headings at its normal weight (owner, 2026-12-29);
 * - what is really drawn is the site's own font files, Nepali above all (Chromium).
 */
const PAGES = [
  "",
  "/poetry",
  "/collections",
  "/latest",
  "/search?q=x",
  "/about",
  "/privacy",
  "/terms",
  "/help",
  "/help/request",
  "/terms/versions",
  "/contact",
  "/account/sign-in",
  "/account/sign-up",
  "/account/forgot-password",
  "/no-such-page-type",
];

for (const locale of ["en", "ne"] as const) {
  test(`every page is set in the site's typefaces (${locale})`, async ({ page, browserName }) => {
    test.setTimeout(150_000);
    for (const path of PAGES) {
      await page.goto(`/${locale}${path}`);
      await page.evaluate(() => document.fonts.ready);
      const { strange, sentences, heavy } = await page.evaluate(() => {
        for (const box of document.querySelectorAll("details")) box.open = true;
        for (const box of document.querySelectorAll("dialog")) box.setAttribute("open", "");
        const name = (el: Element) =>
          `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""} “${el.textContent!.trim().slice(0, 40)}”`;
        const strange: string[] = [];
        const sentences: string[] = [];
        for (const el of document.querySelectorAll("body, body *")) {
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim());
          if (el.matches("script, style, noscript, svg *")) continue;
          if (!own && !el.matches("input, textarea, select, button")) continue;
          const family = getComputedStyle(el).fontFamily;
          const serif = /^"?Gelasio/.test(family);
          if (!serif && !/^system-ui/.test(family)) strange.push(`${name(el)}: ${family}`);
          // The same Devanagari in both.
          if (!/Noto Serif Devanagari/.test(family)) strange.push(`${name(el)}: no Devanagari`);
          const long = el.matches("p") && el.textContent!.trim().length > 90;
          const quiet = el.closest(".site-footer, .field-hint, .field, .age, .skip-link");
          if (!serif && !quiet && (long || el.matches("h1"))) sentences.push(name(el));
        }
        // "Read next" is a label in small capitals, not a heading of the text.
        const heavy = [
          ...document.querySelectorAll("#content :is(h1, h2, h3, h4), dialog :is(h1, h2, h3)"),
        ]
          .filter((el) => {
            const { fontWeight, fontFamily } = getComputedStyle(el);
            return fontWeight !== "400" || !/^"?Gelasio/.test(fontFamily);
          })
          .filter((el) => !el.matches(".smallcaps"))
          .map(name);
        return { strange, sentences, heavy };
      });
      expect(strange, path).toEqual([]);
      expect(heavy, `${path}: headings with their own letter or weight`).toEqual([]);
      expect(sentences, `${path}: sentences and titles in the interface letter`).toEqual([]);
    }

    test.skip(browserName !== "chromium", "What is really drawn is read through Chrome's tools");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    for (const path of ["/privacy", "/help", "/account/sign-up"]) {
      await page.goto(`/${locale}${path}`);
      await page.evaluate(() => document.fonts.ready);
      const { root } = await cdp.send("DOM.getDocument");
      const { nodeIds } = await cdp.send("DOM.querySelectorAll", {
        nodeId: root.nodeId,
        selector: "#content h1, #content p, #content label",
      });
      const drawn = new Map<string, boolean>();
      for (const nodeId of nodeIds) {
        const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
        for (const font of fonts) drawn.set(font.familyName, font.isCustomFont);
      }
      const names = [...drawn.keys()].join(", ");
      if (locale === "ne") expect(drawn.get("Noto Serif Devanagari"), names).toBe(true);
      // No other Devanagari of the computer (Windows: Nirmala, Mangal; Linux: Lohit).
      expect(names).not.toMatch(/Nirmala|Mangal|Lohit|Kokila|Utsaah|Aparajita/);
    }
  });
}
