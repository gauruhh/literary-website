import { describe, expect, it } from "vitest";
import type { PublicationSummary } from "@/lib/content/types";
import { collectionMinutes, otherCollections, type CollectionEntry } from "./collection-page";

const entry = (id: string, over: Partial<PublicationSummary> = {}): CollectionEntry => ({
  detailed: true,
  work: {
    id,
    slug: id,
    form: "stories",
    lang: "en",
    title: `[Placeholder] ${id}`,
    opening: [],
    publishedOn: "2026-12-01",
    wordCount: 460,
    isPlaceholder: false,
    ...over,
  },
});
const kinds = (over: Record<string, string> = {}) =>
  new Map(Object.entries({ a: "story", b: "essay", c: "poem", ...over }));

describe("collectionMinutes (COL-01)", () => {
  it("adds the times of public texts, those in chapters included", () => {
    const entries = [entry("a"), entry("b", { wordCount: undefined, chapterCount: 3 })];
    expect(collectionMinutes(entries, kinds(), new Map([["b", 7]]))).toBe(9);
  });

  it.each([
    ["a protected work", entry("b", { isProtected: true }), kinds()],
    ["a manga", entry("b", { form: "manga" }), kinds({ b: "manga" })],
    ["a PDF, even with a short text", entry("b", { wordCount: 30 }), kinds({ b: "pdf" })],
    ["pictures only", entry("b", { wordCount: 0, figureCount: 4 }), kinds()],
    ["chapters of unknown length", entry("b", { wordCount: undefined, chapterCount: 2 }), kinds()],
    ["a kind that is not known", entry("x"), kinds()],
  ])("is left out with %s", (_, other, known) => {
    expect(collectionMinutes([entry("a"), other], known, new Map([["b", null]]))).toBeNull();
  });

  it("is left out when the catalogue could not be read, or nothing is listed", () => {
    expect(collectionMinutes([{ ...entry("a"), detailed: false }], kinds(), new Map())).toBeNull();
    expect(collectionMinutes([], kinds(), new Map())).toBeNull();
  });
});

describe("otherCollections (COL-02/03)", () => {
  const list = [1, 2, 0, 4].map((workCount, index) => ({ id: `c${index}`, workCount }));
  const ids = (id: string) => otherCollections(list, id).map((collection) => collection.id);
  it("offers at most two others, never this one or an empty one, wrapping round", () => {
    expect(ids("c0")).toEqual(["c1", "c3"]);
    expect(ids("c1")).toEqual(["c3", "c0"]);
    expect(ids("c3")).toEqual(["c0", "c1"]);
  });
  it("offers nothing when there is no other", () => {
    expect(otherCollections([{ id: "only", workCount: 2 }], "only")).toEqual([]);
    expect(otherCollections([], "x")).toEqual([]);
  });
  it("still offers others when this collection is not in the catalogue yet", () => {
    expect(ids("new")).toEqual(["c0", "c1"]);
  });
});
