import {
  Bangers,
  Lora,
  Noto_Serif_Devanagari,
  Patrick_Hand,
  Playfair_Display,
} from "next/font/google";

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

export const notoSerifDevanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-noto-deva",
  display: "swap",
});

export const fontVariables = [playfair.variable, lora.variable, notoSerifDevanagari.variable].join(
  " ",
);

/*
 * Approved fonts for imported manga (owner decision D6; M5 checkpoint 3). SIL Open Font
 * Licence 1.1 (verified in google/fonts: ofl/bangers, ofl/patrickhand). Downloaded at build
 * time and served from our origin; used only inside imported pages.
 */
export const bangers = Bangers({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bangers",
  display: "swap",
});

export const patrickHand = Patrick_Hand({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-patrick-hand",
  display: "swap",
});

export const mangaFontVariables = [bangers.variable, patrickHand.variable].join(" ");
