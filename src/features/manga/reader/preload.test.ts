import { describe, expect, it } from "vitest";
import { pickVariant, preloadIndices } from "./preload";

describe("reader preloading (Phase 4 R4)", () => {
  it("loads the view, the previous view and the next three pages", () => {
    expect(preloadIndices(0, 1, 10)).toEqual([0, 1, 2, 3]);
    expect(preloadIndices(4, 1, 10)).toEqual([3, 4, 5, 6, 7]);
    // A two-page spread: the spread, the previous spread and three pages after it.
    expect(preloadIndices(4, 2, 10)).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });

  it("stays inside the chapter", () => {
    expect(preloadIndices(8, 1, 10)).toEqual([7, 8, 9]);
    expect(preloadIndices(0, 1, 0)).toEqual([]);
  });

  it("picks the variant srcset would pick", () => {
    const variants = [{ w: 1600 }, { w: 400 }, { w: 800 }];
    expect(pickVariant(variants, 700)).toEqual({ w: 800 });
    expect(pickVariant(variants, 100)).toEqual({ w: 400 });
    expect(pickVariant(variants, 5000)).toEqual({ w: 1600 });
  });
});
