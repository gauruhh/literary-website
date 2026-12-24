import {
  Gelasio,
  Lora,
  Noto_Serif_Devanagari,
  Playfair_Display,
  Source_Serif_4,
} from "next/font/google";

/*
 * Specimen fonts (P7-1), self-hosted at build time by next/font like the live site's; no new
 * dependency. Only built with DESIGN_SPECIMENS=1.
 *
 * Proposed: Gelasio (a free serif drawn to Georgia's metrics, with a true italic) for English
 * text and display, matching the Georgia-like serif of the owner's references; Noto Serif
 * Devanagari (as today) for Nepali. Interface labels use the system sans (no download).
 * Comparison faces are not preloaded: the browser fetches them only on the typography sheet,
 * so the byte measurement of every other specimen page is that of the proposal alone.
 */
export const gelasio = Gelasio({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--sp-gelasio",
  display: "swap",
});

export const deva = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  variable: "--sp-deva",
  display: "swap",
});

export const lora = Lora({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--sp-lora",
  display: "swap",
  preload: false,
});

export const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--sp-playfair",
  display: "swap",
  preload: false,
});

export const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--sp-source",
  display: "swap",
  preload: false,
});

export const specimenFontVariables = [gelasio, deva, lora, playfair, sourceSerif]
  .map((f) => f.variable)
  .join(" ");
