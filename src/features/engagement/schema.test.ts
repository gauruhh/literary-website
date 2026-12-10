import { describe, expect, it } from "vitest";
import { emptyCounts, REACTION_KINDS, toggleReactionSchema } from "./schema";

describe("reaction inputs (Phase 5 C3)", () => {
  const workId = "00000000-0000-4000-8000-000000000001";

  it("knows exactly the five reactions, all starting at zero", () => {
    expect(REACTION_KINDS).toEqual([
      "loved",
      "heartbreaking",
      "thought_provoking",
      "beautiful",
      "emotional",
    ]);
    expect(Object.values(emptyCounts())).toEqual([0, 0, 0, 0, 0]);
  });

  it("accepts a known reaction on a work id, and nothing else", () => {
    expect(toggleReactionSchema.safeParse({ workId, kind: "loved", on: true }).success).toBe(true);
    expect(toggleReactionSchema.safeParse({ workId, kind: "angry", on: true }).success).toBe(false);
    expect(toggleReactionSchema.safeParse({ workId: "x", kind: "loved", on: true }).success).toBe(
      false,
    );
    expect(toggleReactionSchema.safeParse({ workId, kind: "loved", on: "yes" }).success).toBe(
      false,
    );
  });
});
