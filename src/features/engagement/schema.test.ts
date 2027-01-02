import { describe, expect, it } from "vitest";
import { emptyCounts, mostUsed, REACTION_EMOJI, REACTION_KINDS, replaceIn, totalOf } from "./kinds";
import { setReactionSchema } from "./schema";

describe("reaction inputs (Phase 5 C3; one reaction, 2026-12-27)", () => {
  const workId = "00000000-0000-4000-8000-000000000001";

  it("knows exactly the five stored reactions, all starting at zero, each with its emoji", () => {
    expect(REACTION_KINDS).toEqual([
      "loved",
      "heartbreaking",
      "thought_provoking",
      "beautiful",
      "emotional",
    ]);
    expect(Object.values(emptyCounts())).toEqual([0, 0, 0, 0, 0]);
    expect(REACTION_KINDS.map((kind) => REACTION_EMOJI[kind])).toEqual([
      "❤️",
      "💔",
      "🤔",
      "✨",
      "🥹",
    ]);
  });

  it("accepts one known reaction or none on a work id, and nothing else", () => {
    const valid = (input: unknown) => setReactionSchema.safeParse(input).success;
    expect(valid({ workId, kind: "loved" })).toBe(true);
    expect(valid({ workId, kind: null })).toBe(true);
    expect(valid({ workId, kind: "angry" })).toBe(false);
    expect(valid({ workId: "x", kind: "loved" })).toBe(false);
    expect(valid({ workId, kind: ["loved", "beautiful"] })).toBe(false);
    expect(valid({ workId })).toBe(false);
  });
});

describe("the totals", () => {
  const counts = { ...emptyCounts(), loved: 2, thought_provoking: 5, beautiful: 2, emotional: 1 };

  it("names the three most used, equal ones in the usual order, never an unused one", () => {
    expect(mostUsed(counts)).toEqual(["thought_provoking", "loved", "beautiful"]);
    expect(mostUsed({ ...emptyCounts(), emotional: 1 })).toEqual(["emotional"]);
    expect(mostUsed(emptyCounts())).toEqual([]);
    expect(totalOf(counts)).toBe(10);
  });

  it("follow a first, a changed and a removed reaction, and several from before the rule", () => {
    expect(totalOf(replaceIn(counts, [], ["loved"]))).toBe(11);
    expect(replaceIn(counts, ["loved"], ["emotional"])).toEqual({
      ...counts,
      loved: 1,
      emotional: 2,
    });
    expect(totalOf(replaceIn(counts, ["loved"], []))).toBe(9);
    expect(totalOf(replaceIn(counts, ["loved", "beautiful"], ["emotional"]))).toBe(9);
    expect(replaceIn(emptyCounts(), ["loved"], [])).toEqual(emptyCounts());
  });
});
