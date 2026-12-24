import { docFigures, docToPlainText, type LiteraryDoc } from "@/lib/content/doc/model";
import { countWords, estimateReadingMinutes } from "@/lib/content/reading-time";
import { cardLang, formOf } from "@/features/catalogue/catalogue";

/*
 * The rules of the chapter list and of reading times (Phase 7 P7-5 F). Pure, so they are
 * unit-tested without a database.
 */

/** A list up to this long is shown whole. */
export const WHOLE_LIST = 12;
const BEFORE = 4;
const NEAR = 10;

export type ChapterGroups = {
  /** Half-open ranges of chapter indexes, together every chapter once and in order. */
  earlier: [number, number];
  near: [number, number];
  later: [number, number];
};

/**
 * A long list opens around the current chapter: the chapters near it are shown, the earlier and
 * the later ones each behind a native disclosure. So the current chapter is always in view
 * without a script, and every chapter can still be chosen directly.
 */
export function chapterGroups(total: number, current: number): ChapterGroups {
  if (total <= WHOLE_LIST) return { earlier: [0, 0], near: [0, total], later: [total, total] };
  let from = Math.min(Math.max(current - BEFORE, 0), total - NEAR);
  let to = from + NEAR;
  // One or two left over are shown, not hidden.
  if (from <= 2) from = 0;
  if (total - to <= 2) to = total;
  return { earlier: [0, from], near: [from, to], later: [to, total] };
}

/**
 * The estimated minutes of a text made of one or more parts (a chapter; a whole chaptered work
 * with its own opening text). Null when it cannot be told reliably: a required part without
 * words (pictures only, or empty) is never guessed.
 */
export function textMinutes(
  work: { kind: string; lang: string },
  parts: readonly { doc: LiteraryDoc; optional?: boolean }[],
): number | null {
  const lang = cardLang(work.lang);
  let wordCount = 0;
  let figureCount = 0;
  for (const { doc, optional } of parts) {
    const words = countWords(docToPlainText(doc), lang);
    if (words === 0 && !optional) return null;
    wordCount += words;
    figureCount += docFigures(doc).length;
  }
  if (wordCount === 0) return null;
  return estimateReadingMinutes({ form: formOf(work.kind), lang, wordCount, figureCount });
}
