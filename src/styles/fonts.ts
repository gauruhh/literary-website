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

export const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  display: "swap",
});

/**
 * Lora italic (OI-03): a real italic for emphasis, epigraphs and dedications in literary texts,
 * instead of a synthesised slant. Not preloaded: the file is fetched only on a page that shows
 * italic text set in it (the .literary-text rules in globals.css).
 */
export const loraItalic = Lora({
  subsets: ["latin"],
  style: "italic",
  variable: "--font-lora-italic",
  display: "swap",
  preload: false,
});

export const notoSerifDevanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-noto-deva",
  display: "swap",
});

export const fontVariables = [
  playfair.variable,
  lora.variable,
  loraItalic.variable,
  notoSerifDevanagari.variable,
].join(" ");
