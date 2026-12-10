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
 * Body text. `block`, not `swap` (Phase 4 R6): prose painted in the fallback and then swapped
 * to Lora re-wraps, and the paragraph grows by a line under everything below it (essay CLS
 * 0.133 at Slow 4G, Admin auth 48467130864). Latin text waits for this preloaded 38 KB file
 * (at most 3 s, then the fallback); Devanagari text never waits, since Lora's unicode-range
 * does not cover it.
 */
export const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  display: "block",
});

export const notoSerifDevanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-noto-deva",
  display: "swap",
});

export const fontVariables = [playfair.variable, lora.variable, notoSerifDevanagari.variable].join(
  " ",
);
