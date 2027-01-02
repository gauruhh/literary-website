import { describe, expect, it } from "vitest";
import {
  countByStatus,
  filterWorks,
  parseWorksFilter,
  worksHref,
  type FilterableWork,
} from "./filter";
import { suggestSlug } from "./slug";

const work = (over: Partial<FilterableWork>): FilterableWork => ({
  title: "Placeholder",
  slug: "placeholder",
  kind: "poem",
  lang: "ne",
  publication: "draft",
  updatedAt: "2026-12-01T00:00:00Z",
  publishedAt: null,
  ...over,
});
const works = [
  work({ title: "नमुना कविता (placeholder)", slug: "one", updatedAt: "2026-12-03T00:00:00Z" }),
  work({
    title: "Placeholder story",
    slug: "two",
    kind: "story",
    lang: "en",
    publication: "published",
    publishedAt: "2026-12-02T00:00:00Z",
    updatedAt: "2026-12-02T00:00:00Z",
  }),
  work({
    title: "Another placeholder",
    slug: "three",
    lang: "mixed",
    publication: "changed",
    publishedAt: "2026-12-04T00:00:00Z",
  }),
];
const slugs = (query: Record<string, string>) =>
  filterWorks(works, parseWorksFilter(query)).map((item) => item.slug);

describe("the works list", () => {
  it("shows everything, the last edited first, for an empty or unknown query", () => {
    expect(slugs({})).toEqual(["one", "two", "three"]);
    expect(slugs({ status: "x", form: "<script>", lang: "fr", sort: "?" })).toEqual([
      "one",
      "two",
      "three",
    ]);
  });
  it("counts a work with waiting changes as published", () => {
    expect(countByStatus(works)).toEqual({ all: 3, published: 2, draft: 1, changed: 1 });
    expect(slugs({ status: "published" })).toEqual(["two", "three"]);
    expect(slugs({ status: "changed" })).toEqual(["three"]);
  });
  it("combines the search with form and language", () => {
    expect(slugs({ q: "PLACEHOLDER", form: "poem" })).toEqual(["one", "three"]);
    expect(slugs({ q: "नमुना" })).toEqual(["one"]);
    expect(slugs({ q: "story placeholder", lang: "en" })).toEqual(["two"]);
    expect(slugs({ q: "nothing" })).toEqual([]);
  });
  it("orders by title and by publication", () => {
    expect(slugs({ sort: "title", lang: "en" })).toEqual(["two"]);
    expect(slugs({ sort: "published" })).toEqual(["three", "two", "one"]);
  });
  it("keeps only changed filters in the address", () => {
    const filter = parseWorksFilter({ q: "नमुना", status: "draft" });
    expect(worksHref(filter, { q: "" })).toBe("/admin/works?status=draft");
    expect(worksHref(filter, { q: "", status: "all" })).toBe("/admin/works");
    expect(new URL(worksHref(filter), "http://x").searchParams.get("q")).toBe("नमुना");
  });
});

describe("suggested web address", () => {
  it("is made from Latin titles only", () => {
    expect(suggestSlug("First Rain: Café’s “Night” 2")).toBe("first-rain-cafes-night-2");
    expect(suggestSlug("नमुना (placeholder)")).toBe("");
    expect(suggestSlug("  — ")).toBe("");
    expect(suggestSlug("a".repeat(119) + " b")).toBe("a".repeat(119));
  });
});
