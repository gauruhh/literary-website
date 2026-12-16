import { describe, expect, it } from "vitest";
import type { PublicationSummary } from "@/lib/content/types";
import { otherWorks, uniqueNeighbours } from "./read-next";

// Fabricated catalogue entries only (CLAUDE.md rule 1).
const work = (id: string, form: PublicationSummary["form"] = "poetry"): PublicationSummary => ({
  id,
  slug: `placeholder-${id}`,
  form,
  lang: "en",
  title: `Placeholder ${id}`,
  opening: [],
  publishedOn: "2026-12-17",
  href: `/works/placeholder-${id}`,
  isPlaceholder: false,
});

// Newest first, as the catalogue lists them.
const catalogue = [
  work("p1"),
  work("s1", "stories"),
  work("p2"),
  work("p3"),
  work("m1", "manga"),
  work("p4"),
];
const ids = (works: PublicationSummary[]) => works.map((w) => w.id);

describe("otherWorks (Read next)", () => {
  it("offers the two works of the same form published just before this one", () => {
    expect(ids(otherWorks(catalogue, { id: "p2", form: "poetry" }))).toEqual(["p3", "p4"]);
  });

  it("wraps round to the newest, never offering the work itself", () => {
    expect(ids(otherWorks(catalogue, { id: "p4", form: "poetry" }))).toEqual(["p1", "p2"]);
    expect(ids(otherWorks(catalogue, { id: "p3", form: "poetry" }))).toEqual(["p4", "p1"]);
  });

  it("never offers another form, an excluded work, or a work without a page", () => {
    const linkless = { ...work("p5"), href: undefined };
    const result = otherWorks(
      [...catalogue, linkless],
      { id: "p1", form: "poetry" },
      new Set(["p2"]),
    );
    expect(ids(result)).toEqual(["p3", "p4"]);
  });

  it("offers fewer, or none, when the form has few works", () => {
    expect(ids(otherWorks(catalogue, { id: "s1", form: "stories" }))).toEqual([]);
    expect(ids(otherWorks(catalogue, { id: "m9", form: "manga" }))).toEqual(["m1"]);
    expect(ids(otherWorks(catalogue, { id: "p1", form: "poetry" }, new Set(), 1))).toEqual(["p2"]);
  });

  it("keeps protected works, which carry only their catalogue fields", () => {
    const locked = { ...work("p9"), isProtected: true };
    expect(otherWorks([work("p1"), locked], { id: "p1", form: "poetry" })).toEqual([locked]);
  });
});

describe("uniqueNeighbours (Read next)", () => {
  const n = (slug: string) => ({ slug, title: `Placeholder ${slug}` });
  const entry = (slug: string, previous: string | null, next: string | null) => ({
    slug,
    previous: previous ? n(previous) : null,
    next: next ? n(next) : null,
  });

  it("offers a next work shared by two collections once, and keeps both collections", () => {
    const result = uniqueNeighbours([entry("k", null, "b"), entry("s", null, "b")]);
    expect(result.map((c) => c.slug)).toEqual(["k", "s"]);
    expect(result.map((c) => c.next?.slug ?? null)).toEqual(["b", null]);
  });

  it("offers a shared previous work once", () => {
    const result = uniqueNeighbours([entry("k", "a", "c"), entry("s", "a", null)]);
    expect(result.map((c) => c.previous?.slug ?? null)).toEqual(["a", null]);
    expect(result[0]?.next?.slug).toBe("c");
  });

  it("offers a work that is one collection's next and another's previous as next", () => {
    const result = uniqueNeighbours([entry("k", "x", null), entry("s", null, "x")]);
    expect(result[0]?.previous).toBeNull();
    expect(result[1]?.next?.slug).toBe("x");
  });

  it("leaves distinct neighbours unchanged", () => {
    const input = [entry("k", "a", "b"), entry("s", "c", "d")];
    expect(uniqueNeighbours(input)).toEqual(input);
  });
});
