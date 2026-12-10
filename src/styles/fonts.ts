import { Lora, Noto_Serif_Devanagari, Playfair_Display } from "next/font/google";

/**
 * Self-hosted at build time by next/font (no runtime requests to Google).
 * Variable fonts keep each family to a single file per subset; metric-adjusted fallbacks
 * keep CLS near zero (DESIGN.md §3).
 */
export const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

/**
 * Body text: `optional`, not `swap` (Phase 4 R6). Its metric-matched fallback is
 * local("Times New Roman"), which Linux and Android do not have; there, English prose painted
 * in the system serif re-wrapped when Lora arrived and pushed everything below it down (essay
 * CLS 0.13 at Slow 4G; Admin auth 48472089712: the paragraph grew 28 → 56 px at 1.14 s).
 * Lora is preloaded, so it is used whenever it arrives in time, and cached for the next page;
 * on a slow first visit that page keeps the fallback instead of re-flowing under the reader.
 * Devanagari keeps `swap` (Nepali typography unchanged).
 */
export const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  display: "optional",
});

export const notoSerifDevanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-noto-deva",
  display: "swap",
});

export const fontVariables = [playfair.variable, lora.variable, notoSerifDevanagari.variable].join(
  " ",
);
