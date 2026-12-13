import type { ContentLang, LiteraryForm } from "./types";

/**
 * Reading-time estimation (REQUIREMENTS.md FR-17).
 *
 * Rates are deliberately conservative starting points, to be calibrated against measured
 * baselines in Phase 4 (ROADMAP acceptance: within ±20%):
 * - English prose: ~230 words per minute (common adult silent-reading average).
 * - Nepali prose: ~150 words per minute. Devanagari words carry more graphemes, and
 *   published reading-speed data is scarce, so this is an assumption.
 * - Verse is read more slowly, so poetry applies a 0.75 factor.
 * - Manga and illustrated works use a per-page estimate.
 * - Each figure of a text adds 10 seconds (FR-07, owner decision F3, 2026-12-13); its caption
 *   is counted with the words.
 */
export const WORDS_PER_MINUTE: Readonly<Record<ContentLang, number>> = { en: 230, ne: 150 };
export const VERSE_FACTOR = 0.75;
export const SECONDS_PER_ILLUSTRATED_PAGE = 12;
export const SECONDS_PER_FIGURE = 10;

/** Counts words using the platform's Unicode word segmentation (handles Devanagari). */
export function countWords(text: string, lang: ContentLang): number {
  if (!text.trim()) return 0;
  const segmenter = new Intl.Segmenter(lang, { granularity: "word" });
  let count = 0;
  for (const segment of segmenter.segment(text)) {
    if (segment.isWordLike) count += 1;
  }
  return count;
}

export type ReadingTimeInput = {
  form: LiteraryForm;
  lang: ContentLang;
  wordCount?: number;
  pageCount?: number;
  /** Images in the text (FR-07). */
  figureCount?: number;
};

/** Whole minutes, never less than 1 for non-empty works; 0 for empty works. */
export function estimateReadingMinutes({
  form,
  lang,
  wordCount = 0,
  pageCount = 0,
  figureCount = 0,
}: ReadingTimeInput): number {
  if (wordCount < 0 || pageCount < 0 || figureCount < 0) {
    throw new RangeError("Counts must be non-negative");
  }

  let seconds = 0;
  if (wordCount > 0) {
    const rate = WORDS_PER_MINUTE[lang] * (form === "poetry" ? VERSE_FACTOR : 1);
    seconds += (wordCount / rate) * 60;
  }
  if (pageCount > 0) seconds += pageCount * SECONDS_PER_ILLUSTRATED_PAGE;
  if (figureCount > 0) seconds += figureCount * SECONDS_PER_FIGURE;

  if (seconds === 0) return 0;
  return Math.max(1, Math.round(seconds / 60));
}
