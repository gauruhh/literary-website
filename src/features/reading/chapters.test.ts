import { describe, expect, it } from "vitest";
import type { LiteraryDoc } from "@/lib/content/doc/model";
import { chapterGroups, textMinutes, WHOLE_LIST } from "./chapters";

const text = (words: number): LiteraryDoc =>
  ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "word ".repeat(words) }] }],
  }) as LiteraryDoc;
const empty = { type: "doc", content: [{ type: "paragraph" }] } as LiteraryDoc;

describe("chapterGroups", () => {
  it("shows a short list whole", () => {
    expect(chapterGroups(WHOLE_LIST, 5)).toEqual({
      earlier: [0, 0],
      near: [0, 12],
      later: [12, 12],
    });
  });

  it("holds every chapter once, in order, with the current one near, for any length", () => {
    for (const total of [1, 2, 12, 13, 14, 25, 60, 200]) {
      for (let current = 0; current < total; current += 1) {
        const { earlier, near, later } = chapterGroups(total, current);
        expect([earlier[0], near[0], later[0], total]).toEqual([0, earlier[1], near[1], later[1]]);
        expect(current).toBeGreaterThanOrEqual(near[0]);
        expect(current).toBeLessThan(near[1]);
        expect(near[1] - near[0]).toBeLessThanOrEqual(14);
        for (const [from, to] of [earlier, later]) expect([1, 2]).not.toContain(to - from);
      }
    }
  });

  it("opens the 60-chapter list around the current chapter", () => {
    expect(chapterGroups(60, 0)).toEqual({ earlier: [0, 0], near: [0, 10], later: [10, 60] });
    expect(chapterGroups(60, 29)).toEqual({ earlier: [0, 25], near: [25, 35], later: [35, 60] });
    expect(chapterGroups(60, 59)).toEqual({ earlier: [0, 50], near: [50, 60], later: [60, 60] });
  });
});

describe("textMinutes", () => {
  const story = { kind: "story", lang: "en" };
  it("adds the parts before rounding", () => {
    expect(textMinutes(story, [{ doc: text(345) }, { doc: text(345) }])).toBe(3);
  });
  it("uses the Nepali rate for Nepali and mixed works", () => {
    expect(textMinutes({ kind: "story", lang: "ne" }, [{ doc: text(300) }])).toBe(2);
    expect(textMinutes({ kind: "story", lang: "mixed" }, [{ doc: text(300) }])).toBe(2);
  });
  it("never guesses: a chapter without words leaves the total out", () => {
    expect(textMinutes(story, [{ doc: text(500) }, { doc: empty }])).toBeNull();
    expect(textMinutes(story, [])).toBeNull();
  });
  it("lets the work's own opening text be empty", () => {
    expect(textMinutes(story, [{ doc: empty, optional: true }, { doc: text(460) }])).toBe(2);
  });
});
