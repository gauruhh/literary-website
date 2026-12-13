import { describe, expect, it } from "vitest";
import {
  countWords,
  estimateReadingMinutes,
  SECONDS_PER_ILLUSTRATED_PAGE,
  WORDS_PER_MINUTE,
} from "./reading-time";

describe("countWords", () => {
  it("counts English words, ignoring punctuation", () => {
    expect(countWords("Lorem ipsum, dolor sit-amet.", "en")).toBe(5);
  });

  it("counts Devanagari words and ignores danda punctuation", () => {
    expect(countWords("नमुना पङ्क्ति एक। नमुना पङ्क्ति दुई॥", "ne")).toBe(6);
  });

  it("returns 0 for empty or whitespace-only text", () => {
    expect(countWords("", "en")).toBe(0);
    expect(countWords("   \n\t ", "ne")).toBe(0);
  });
});

describe("estimateReadingMinutes", () => {
  it("uses the English prose rate", () => {
    expect(
      estimateReadingMinutes({ form: "writings", lang: "en", wordCount: WORDS_PER_MINUTE.en * 4 }),
    ).toBe(4);
  });

  it("reads Nepali more slowly than English for the same word count", () => {
    const words = 1500;
    const ne = estimateReadingMinutes({ form: "stories", lang: "ne", wordCount: words });
    const en = estimateReadingMinutes({ form: "stories", lang: "en", wordCount: words });
    expect(ne).toBeGreaterThan(en);
  });

  it("reads verse more slowly than prose", () => {
    const words = 900;
    expect(
      estimateReadingMinutes({ form: "poetry", lang: "en", wordCount: words }),
    ).toBeGreaterThan(estimateReadingMinutes({ form: "writings", lang: "en", wordCount: words }));
  });

  it("estimates illustrated works per page", () => {
    const pages = 50;
    expect(estimateReadingMinutes({ form: "manga", lang: "ne", pageCount: pages })).toBe(
      Math.round((pages * SECONDS_PER_ILLUSTRATED_PAGE) / 60),
    );
  });

  it("never shows less than one minute for a non-empty work, and 0 for an empty one", () => {
    expect(estimateReadingMinutes({ form: "poetry", lang: "ne", wordCount: 5 })).toBe(1);
    expect(estimateReadingMinutes({ form: "poetry", lang: "ne" })).toBe(0);
  });

  it("adds 10 seconds for each figure (FR-07, F3)", () => {
    // 460 English prose words = 2 minutes; 6 figures add 1 minute.
    expect(estimateReadingMinutes({ form: "stories", lang: "en", wordCount: 460 })).toBe(2);
    expect(
      estimateReadingMinutes({ form: "stories", lang: "en", wordCount: 460, figureCount: 6 }),
    ).toBe(3);
    expect(estimateReadingMinutes({ form: "stories", lang: "en", figureCount: 1 })).toBe(1);
    // An image-only work (owner, 2026-12-14) still shows a reading time.
    expect(
      estimateReadingMinutes({ form: "poetry", lang: "ne", wordCount: 0, figureCount: 1 }),
    ).toBe(1);
    expect(() => estimateReadingMinutes({ form: "stories", lang: "en", figureCount: -1 })).toThrow(
      RangeError,
    );
  });

  it("rejects negative counts", () => {
    expect(() => estimateReadingMinutes({ form: "stories", lang: "en", wordCount: -1 })).toThrow(
      RangeError,
    );
  });
});
