import { describe, expect, it } from "vitest";
import { parseResumePoint, resumeKey, scrollFraction } from "./resume";

describe("resume position (Phase 4 R3)", () => {
  it("reads a stored point and clamps the scroll", () => {
    expect(parseResumePoint('{"chapter":"chapter-2","scroll":0.4}')).toEqual({
      chapter: "chapter-2",
      scroll: 0.4,
    });
    expect(parseResumePoint('{"chapter":"c","scroll":7}')).toEqual({ chapter: "c", scroll: 1 });
    expect(parseResumePoint('{"chapter":"c"}')).toEqual({ chapter: "c", scroll: 0 });
  });

  it("ignores anything else, including addresses that are not slugs", () => {
    for (const raw of [null, "", "not json", "[]", '{"chapter":"../x"}', '{"chapter":"//evil"}'])
      expect(parseResumePoint(raw)).toBeNull();
  });

  it("measures how far down the page the reader is", () => {
    expect(scrollFraction(500, 2000, 1000)).toBe(0.5);
    expect(scrollFraction(0, 800, 1000)).toBe(0);
    expect(scrollFraction(5000, 2000, 1000)).toBe(1);
  });

  it("keys the point by work", () => {
    expect(resumeKey("abc")).toBe("resume:abc");
  });
});
