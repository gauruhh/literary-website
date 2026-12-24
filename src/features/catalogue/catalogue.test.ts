import { describe, expect, it } from "vitest";
import {
  browsableCollections,
  formOf,
  openingLines,
  selectedWorks,
  toCollection,
  toPublication,
  type CatalogueWorkRow,
} from "./catalogue";

// All text is labelled placeholder (CLAUDE.md rule 1).
const VERSE = "नमुना पङ्क्ति १ (placeholder)\n    नमुना पङ्क्ति २ (placeholder)";
const verseDoc = {
  type: "doc",
  content: [
    { type: "verse", content: [{ type: "text", text: VERSE }] },
    { type: "paragraph", content: [{ type: "text", text: "placeholder second block" }] },
  ],
};

const row = (over: Partial<CatalogueWorkRow> = {}): CatalogueWorkRow => ({
  id: "w1",
  slug: "placeholder-poem",
  kind: "poem",
  lang: "ne",
  title: "नमुना कविता (placeholder)",
  excerpt: null,
  published_at: "2026-12-09T10:20:30+00:00",
  featured_rank: null,
  published_doc: verseDoc,
  chapter_count: 0,
  ...over,
});

describe("catalogue mapping", () => {
  it("maps every kind to a public form", () => {
    expect(["poem", "story", "essay", "pdf", "manga", "illustrated"].map(formOf)).toEqual([
      "poetry",
      "stories",
      "writings",
      "writings",
      "manga",
      "manga",
    ]);
  });

  it("takes the opening exactly as authored: the first block, split only at its line breaks", () => {
    expect(openingLines(verseDoc, null)).toEqual(VERSE.split("\n"));
    expect(openingLines(verseDoc, null)[1]).toBe("    नमुना पङ्क्ति २ (placeholder)");
    expect(openingLines(verseDoc, "placeholder excerpt\nline two")).toEqual([
      "placeholder excerpt",
      "line two",
    ]);
    expect(openingLines({ type: "doc", content: [{ type: "script" }] }, null)).toEqual([]);
  });

  it("builds a linked card with reading time for a single-text work", () => {
    const work = toPublication(row())!;
    expect(work).toMatchObject({
      form: "poetry",
      lang: "ne",
      href: "/works/placeholder-poem",
      publishedOn: "2026-12-09",
      isPlaceholder: false,
    });
    expect(work.wordCount).toBeGreaterThan(0);
    expect(work.chapterCount).toBeUndefined();
  });

  it("counts chapters instead of words for works told in chapters, and none for manga", () => {
    const story = toPublication(row({ kind: "story", chapter_count: 2 }))!;
    expect(story.chapterCount).toBe(2);
    expect(story.wordCount).toBeUndefined();
    const manga = toPublication(row({ kind: "manga", lang: "mixed" }))!;
    expect(manga.wordCount).toBeUndefined();
    expect(manga.opening).toEqual([]);
    expect(manga.lang).toBe("ne");
  });

  it("never lists a row without a title or publication time", () => {
    expect(toPublication(row({ title: null }))).toBeNull();
    expect(toPublication(row({ published_at: null }))).toBeNull();
  });

  it("selects ranked works in rank order, at most three, and nothing when none is ranked (D3)", () => {
    const works = ["a", "b", "c", "d"].map((id) => toPublication(row({ id }))!);
    // Q2: no ranked work means no favourites; never the most recent works instead.
    expect(selectedWorks(works, new Map())).toEqual([]);
    expect(
      selectedWorks(
        works,
        new Map([
          ["a", 4],
          ["b", 3],
          ["c", 2],
          ["d", 1],
        ]),
      ).map((w) => w.id),
    ).toEqual(["d", "c", "b"]);
    // A ranked work that is not listed (unpublished, in Trash) is simply absent.
    expect(selectedWorks(works.slice(1), new Map([["a", 1]]))).toEqual([]);
    expect(
      selectedWorks(
        works,
        new Map([
          ["d", 1],
          ["b", 2],
        ]),
      ).map((w) => w.id),
    ).toEqual(["d", "b"]);
  });

  it("gives a collection the form most of its listed works share, counting only visible ones", () => {
    const collection = toCollection(
      {
        id: "c1",
        slug: "placeholder-series",
        kind: "series",
        lang: "en",
        title: "Placeholder series",
        collection_items: [
          { works: { kind: "story", title: "a" } },
          { works: { kind: "story", title: "b" } },
          { works: { kind: "poem", title: "c" } },
          { works: null },
        ],
      },
      1,
    );
    expect(collection).toMatchObject({
      form: "stories",
      workCount: 3,
      tone: "sepia",
      href: "/collections/placeholder-series",
    });
    expect(collection).not.toHaveProperty("description");
  });

  it("browses only collections with a listed work; search keeps them all", () => {
    const empty = { id: "e", workCount: 0 };
    const one = { id: "o", workCount: 1 };
    expect(browsableCollections([empty, one, empty])).toEqual([one]);
    expect(browsableCollections([])).toEqual([]);
  });

  it("keeps a collection's description exactly as published (D9 two-line excerpt)", () => {
    const description = ["  Placeholder description line one.", "Line two (fabricated)."].join(
      String.fromCharCode(10),
    );
    const collection = toCollection(
      {
        id: "c2",
        slug: "placeholder-collection",
        kind: "collection",
        lang: "ne",
        title: "Placeholder collection",
        description,
        collection_items: [],
      },
      0,
    );
    expect(collection.description).toBe(description);
    expect(
      toCollection({ ...collection, description: "   ", collection_items: [] } as never, 0),
    ).not.toHaveProperty("description");
  });
});

describe("catalogue mapping of figures (FR-07)", () => {
  const figure = {
    type: "figure",
    attrs: {
      mediaId: "0f000000-0000-4000-8000-000000000001",
      alt: "Placeholder alt",
      decorative: false,
    },
    content: [{ type: "text", text: "Placeholder caption" }],
  };
  const withFigure = { type: "doc", content: [figure, ...verseDoc.content] };

  it("skips images when taking the opening", () => {
    expect(openingLines(withFigure, null)[0]).toBe("नमुना पङ्क्ति १ (placeholder)");
  });

  it("counts figures for the reading time of a single-text work", () => {
    expect(toPublication(row({ published_doc: withFigure }))?.figureCount).toBe(1);
    expect(toPublication(row())?.figureCount).toBeUndefined();
    expect(
      toPublication(row({ published_doc: withFigure, chapter_count: 2 }))?.figureCount,
    ).toBeUndefined();
  });

  it("an image-only work (owner, 2026-12-14): no opening lines, one figure, no words", () => {
    const uncaptioned = { ...figure, content: [] };
    const imageOnly = { type: "doc", content: [uncaptioned] };
    expect(openingLines(imageOnly, null)).toEqual([]);
    const card = toPublication(row({ published_doc: imageOnly }));
    expect(card).toMatchObject({ opening: [], wordCount: 0, figureCount: 1 });
  });
});

describe("catalogue mapping of the completion status (D5)", () => {
  it("has no status before migration 18 (the field is absent) or when not set", () => {
    expect(toPublication(row({ kind: "story" }))).not.toHaveProperty("completion");
    expect(toPublication(row({ kind: "story", completion: null }))).not.toHaveProperty(
      "completion",
    );
  });

  it("carries a set status, for protected works too (Q7), and ignores unknown values", () => {
    expect(toPublication(row({ kind: "story", completion: "complete" }))?.completion).toBe(
      "complete",
    );
    const locked = toPublication(
      row({ kind: "manga", completion: "ongoing", access_level: "protected", published_doc: null }),
    );
    expect(locked).toMatchObject({ completion: "ongoing", isProtected: true, opening: [] });
    expect(toPublication(row({ kind: "story", completion: "finished" }))).not.toHaveProperty(
      "completion",
    );
  });
});
