import { Gelasio, Noto_Serif_Devanagari } from "next/font/google";

/**
 * Self-hosted at build time by next/font (no runtime requests to Google).
 *
 * Phase 7 (D1, owner 2026-12-16): Gelasio for English text and display, with its true italic
 * (no synthesised slant), and Noto Serif Devanagari for Nepali. Gelasio is drawn to Georgia's
 * metrics; the metric-adjusted fallback keeps layout shift near zero.
 *
 * `optional`, not `swap` (Phase 4 R6, kept): the fallback is metric-matched to
 * local("Times New Roman"), which Linux and Android do not have; there, English text painted in
 * the system serif re-wrapped when the web font arrived (essay CLS 0.13 at Slow 4G). The font is
 * preloaded, used whenever it arrives in time and cached for the next page; on a slow first
 * visit that page keeps the fallback instead of re-flowing under the reader.
 * Devanagari keeps `swap` (Nepali typography unchanged).
 */
export const gelasio = Gelasio({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-gelasio",
  display: "optional",
});

export const notoSerifDevanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-noto-deva",
  display: "swap",
});

export const fontVariables = [gelasio.variable, notoSerifDevanagari.variable].join(" ");
