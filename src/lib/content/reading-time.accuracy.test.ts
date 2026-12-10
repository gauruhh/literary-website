import { describe, expect, it } from "vitest";
import { docToPlainText, type LiteraryDoc } from "./doc/model";
import { countWords, estimateReadingMinutes, WORDS_PER_MINUTE } from "./reading-time";

/*
 * Phase 4 R6: reading-time accuracy, within ±20% (ROADMAP Phase 4 acceptance), on FABRICATED
 * placeholder samples (owner decision 2026-12-10). No literary text is used or invented: the
 * samples are placeholder words repeated to known lengths, through the same path the site
 * uses (document → plain text → word count → estimate).
 *
 * Baselines:
 * - English prose: 238 words per minute, the average adult silent reading rate for
 *   non-fiction (Brysbaert 2019, "How many words do we read per minute?", Journal of Memory
 *   and Language 109). Fiction measures faster (about 260), so 238 is the stricter baseline.
 * - Nepali prose: no published silent-reading rate was found to cite. The baseline is the
 *   documented assumption itself (150 words per minute, reading-time.ts), so this checks
 *   word counting and rounding, not the rate. Calibrating the Nepali rate needs timed human
 *   reading (ROADMAP OI, after V1).
 * - Verse: the prose baseline slowed by the documented 0.75 factor (an assumption as well).
 */

const ENGLISH_BASELINE_WPM = 238;
const TOLERANCE = 0.2;

const EN_WORDS = ["placeholder", "sample", "text", "for", "testing", "only", "lorem", "ipsum"];
// Conjuncts, matras, nukta-free virama clusters and anusvara: what Devanagari segmentation
// must not split inside a word.
const NE_WORDS = ["नमुना", "पङ्क्ति", "परीक्षण", "क्षेत्र", "स्वरूप", "द्वार", "कृत्रिम", "संख्या"];

/** A fabricated document of `words` placeholder words in paragraphs of about 60 words. */
function sampleDoc(vocabulary: string[], words: number, stop: string): LiteraryDoc {
  const paragraphs: string[] = [];
  for (let start = 0; start < words; start += 60) {
    const length = Math.min(60, words - start);
    const sentence: string[] = [];
    for (let i = 0; i < length; i += 1) {
      sentence.push(vocabulary[(start + i) % vocabulary.length]!);
      if ((i + 1) % 12 === 0 && i + 1 < length) sentence[sentence.length - 1] += stop;
    }
    paragraphs.push(`${sentence.join(" ")}${stop}`);
  }
  return {
    type: "doc",
    content: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
  } as LiteraryDoc;
}

function within(actual: number, expected: number) {
  expect(Math.abs(actual - expected) / expected).toBeLessThanOrEqual(TOLERANCE);
}

describe("reading time within ±20% on fabricated samples (Phase 4 R6)", () => {
  // From a short piece (3 minutes) to a long story; whole-minute rounding matters most at
  // the short end.
  const LENGTHS_MINUTES = [3, 5, 8, 12, 20, 45];

  it("counts fabricated Nepali and English samples exactly", () => {
    for (const words of [120, 777, 3000]) {
      expect(countWords(docToPlainText(sampleDoc(EN_WORDS, words, ".")), "en")).toBe(words);
      expect(countWords(docToPlainText(sampleDoc(NE_WORDS, words, "।")), "ne")).toBe(words);
    }
  });

  it("English prose: within ±20% of the published baseline", () => {
    for (const minutes of LENGTHS_MINUTES) {
      const words = minutes * ENGLISH_BASELINE_WPM;
      const counted = countWords(docToPlainText(sampleDoc(EN_WORDS, words, ".")), "en");
      within(estimateReadingMinutes({ form: "stories", lang: "en", wordCount: counted }), minutes);
    }
  });

  it("Nepali prose: within ±20% of the documented rate after counting and rounding", () => {
    for (const minutes of LENGTHS_MINUTES) {
      const words = minutes * WORDS_PER_MINUTE.ne;
      const counted = countWords(docToPlainText(sampleDoc(NE_WORDS, words, "।")), "ne");
      within(estimateReadingMinutes({ form: "stories", lang: "ne", wordCount: counted }), minutes);
    }
  });

  it("verse: within ±20% of the prose baseline slowed by the verse factor", () => {
    for (const minutes of LENGTHS_MINUTES) {
      const words = Math.round(minutes * ENGLISH_BASELINE_WPM * 0.75);
      const counted = countWords(docToPlainText(sampleDoc(EN_WORDS, words, ".")), "en");
      within(estimateReadingMinutes({ form: "poetry", lang: "en", wordCount: counted }), minutes);
    }
  });
});
