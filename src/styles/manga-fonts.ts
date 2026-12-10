import { Bangers, Patrick_Hand } from "next/font/google";

/*
 * Approved fonts for imported manga (owner decision D6; M5 checkpoint 3). SIL Open Font
 * Licence 1.1 (verified in google/fonts: ofl/bangers, ofl/patrickhand). Downloaded at build
 * time and served from our origin; used only inside imported pages.
 *
 * In their own module with preload off (Phase 4 R6): a font module's fonts are preloaded on
 * every page that imports it, and these are needed only when a manga page uses them.
 */
export const bangers = Bangers({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bangers",
  display: "swap",
  preload: false,
});

export const patrickHand = Patrick_Hand({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-patrick-hand",
  display: "swap",
  preload: false,
});

export const mangaFontVariables = [bangers.variable, patrickHand.variable].join(" ");
