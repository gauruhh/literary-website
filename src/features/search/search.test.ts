import { describe, expect, it } from "vitest";
import type { Catalogue } from "@/features/catalogue/catalogue";
import type { CollectionSummary, PublicationSummary } from "@/lib/content/types";
import { buildSearchIndex, WEIGHTS, type SearchWorkRow } from "./entries";
import { parseQuery, scoreEntry, searchEntries, SEARCH_LIMITS } from "./match";
import { normalizeForSearch } from "./normalize";
import { NO_FILTERS, parseFilters, searchHref, seeAllHref } from "./filters";
import { runSearch } from "./results";

/* All titles and descriptions below are fabricated placeholders (hard rule 1). */

const ZWJ = "‍";
const ZWNJ = "‌";

describe("normalizeForSearch", () => {
  it("composes to NFC, so decomposed input matches", () => {
    const decomposed = "Café"; // e + combining acute
    expect(normalizeForSearch(decomposed)).toBe(normalizeForSearch("Café"));
    expect(normalizeForSearch(decomposed)).toBe("café");
  });

  it("removes zero-width joiners and non-joiners and soft hyphens", () => {
    expect(normalizeForSearch(`क्${ZWJ}ष`)).toBe("क्ष");
    expect(normalizeForSearch(`क्${ZWNJ}ष`)).toBe("क्ष");
    expect(normalizeForSearch("place­holder")).toBe("placeholder");
  });

  it("reads Devanagari digits as ASCII digits", () => {
    expect(normalizeForSearch("कविता २०२६")).toBe("कविता 2026");
  });

  it("treats punctuation, the danda and white space as separators", () => {
    expect(normalizeForSearch("एक।दुई॥ तीन—four,  five\n\tsix")).toBe("एक दुई तीन four five six");
    expect(normalizeForSearch("  “Quoted”  ")).toBe("quoted");
  });

  it("lower-cases Latin and leaves Devanagari unchanged", () => {
    expect(normalizeForSearch("PLACEHOLDER Poem")).toBe("placeholder poem");
    expect(normalizeForSearch("नेपाली")).toBe("नेपाली");
  });

  it("keeps vowel signs, virama and nukta (they are letters, not punctuation)", () => {
    expect(normalizeForSearch("सँगै ठूलो क्षण")).toBe("सँगै ठूलो क्षण");
  });
});

describe("parseQuery", () => {
  it("splits words and keeps quoted phrases together", () => {
    expect(parseQuery('river "evening lamp" stone').terms).toEqual([
      "river",
      "evening lamp",
      "stone",
    ]);
    expect(parseQuery("“साँझको बत्ती” नदी").terms).toEqual(["साँझको बत्ती", "नदी"]);
  });

  it("drops duplicate terms", () => {
    expect(parseQuery("Lamp lamp LAMP").terms).toEqual(["lamp"]);
  });

  it("refuses queries shorter than two characters", () => {
    expect(parseQuery("a").tooShort).toBe(true);
    expect(parseQuery("क").tooShort).toBe(true);
    expect(parseQuery(" ! ").tooShort).toBe(true);
    expect(parseQuery("ab").tooShort).toBe(false);
  });

  it("cuts a query longer than 100 characters at a word boundary", () => {
    const words = Array.from({ length: 30 }, (_, i) => `w${String(i).padStart(3, "0")}`);
    const parsed = parseQuery(words.join(" "));
    expect(parsed.shortened).toBe(true);
    expect([...parsed.normalized].length).toBeLessThanOrEqual(SEARCH_LIMITS.maxLength);
    expect(parsed.terms.every((term) => words.includes(term))).toBe(true);
  });

  it("cuts a single over-long term to 100 characters", () => {
    const parsed = parseQuery("x".repeat(101));
    expect(parsed.shortened).toBe(true);
    expect(parsed.terms).toEqual(["x".repeat(100)]);
  });

  it("accepts exactly 100 characters unchanged", () => {
    const parsed = parseQuery("y".repeat(100));
    expect(parsed.shortened).toBe(false);
    expect(parsed.terms[0]).toHaveLength(100);
  });

  it("uses only the first 8 terms", () => {
    const parsed = parseQuery("one two three four five six seven eight nine");
    expect(parsed.termsDropped).toBe(true);
    expect(parsed.terms).toHaveLength(8);
    expect(parsed.terms.at(-1)).toBe("eight");
  });

  it("reads at most 300 raw characters", () => {
    const parsed = parseQuery(`${"z ".repeat(200)}`);
    expect(parsed.shortened).toBe(true);
  });
});

/* ── Index and matching ─────────────────────────────────────────────────────────────── */

const row = (overrides: Partial<SearchWorkRow> & { id: string }): SearchWorkRow => ({
  kind: "poem",
  lang: "en",
  title: "Placeholder title",
  subtitle: null,
  excerpt: null,
  published_at: "2026-12-01T10:00:00Z",
  ...overrides,
});

const index = buildSearchIndex(
  [
    row({ id: "w1", title: "Placeholder river poem", published_at: "2026-12-01T10:00:00Z" }),
    row({
      id: "w2",
      title: "Placeholder lamp story",
      kind: "story",
      subtitle: "A river in the subtitle",
      published_at: "2026-12-02T10:00:00Z",
    }),
    row({
      id: "w3",
      title: "प्लेसहोल्डर साँझ कविता",
      lang: "ne",
      excerpt: "नदीको किनारमा प्लेसहोल्डर परिचय",
      published_at: "2026-12-03T10:00:00Z",
    }),
    row({ id: "w4", title: null }),
  ],
  [
    {
      id: "c1",
      kind: "series",
      lang: "en",
      title: "Placeholder river series",
      description: "Fabricated description",
      published_at: "2026-12-04T10:00:00Z",
    },
  ],
);

const ids = (query: string, entries = index.works) =>
  searchEntries(entries, parseQuery(query)).results.map((entry) => entry.id);

describe("buildSearchIndex", () => {
  it("leaves out works without a title", () => {
    expect(index.works.map((entry) => entry.id)).toEqual(["w1", "w2", "w3"]);
  });

  it("holds only normalised catalogue fields with their weights", () => {
    const w2 = index.works.find((entry) => entry.id === "w2")!;
    expect(w2.fields.map((field) => field.weight)).toEqual([
      WEIGHTS.title,
      WEIGHTS.subtitle,
      WEIGHTS.formOrLanguage,
    ]);
    expect(Object.keys(w2).sort()).toEqual(["fields", "id", "publishedAt", "title"]);
  });

  it("never copies a field it was not given, even if the row carries one", () => {
    const withText = {
      ...row({ id: "p1", title: "Placeholder protected title", excerpt: "Placeholder blurb" }),
      opening_doc: { type: "doc", content: [{ type: "text", text: "secretword" }] },
      published_doc: "secretword",
      chapter_count: 3,
    } as SearchWorkRow;
    const built = buildSearchIndex([withText], []);
    expect(JSON.stringify(built)).not.toContain("secretword");
    expect(searchEntries(built.works, parseQuery("secretword")).total).toBe(0);
    expect(searchEntries(built.works, parseQuery("blurb")).total).toBe(1);
    expect(searchEntries(built.works, parseQuery("protected title")).total).toBe(1);
  });
});

describe("matching", () => {
  it("requires every term (AND)", () => {
    expect(ids("placeholder river")).toEqual(["w1", "w2"]);
    expect(ids("river lamp")).toEqual(["w2"]);
    expect(ids("river missing")).toEqual([]);
  });

  it("matches inside words (substring)", () => {
    expect(ids("iver")).toEqual(["w1", "w2"]);
  });

  it("matches a quoted phrase only as a phrase", () => {
    expect(ids('"river poem"')).toEqual(["w1"]);
    expect(ids('"poem river"')).toEqual([]);
  });

  it("finds Nepali in titles and descriptions, with Devanagari digits and joiners", () => {
    expect(ids("साँझ")).toEqual(["w3"]);
    expect(ids("नदीको")).toEqual(["w3"]);
    expect(ids(`प्लेसहोल्डर${ZWJ} परिचय`)).toEqual(["w3"]);
  });

  it("finds form and language words in both languages", () => {
    expect(ids("कविता")).toEqual(["w3", "w1"]);
    expect(ids("story")).toEqual(["w2"]);
    expect(ids("नेपाली")).toEqual(["w3"]);
    expect(ids("english")).toEqual(["w2", "w1"]);
  });

  it("ranks the title above the subtitle, then the newest first", () => {
    // w1 has "river" in its title (8 + 2), w2 in its subtitle (5 + 2).
    expect(ids("river")).toEqual(["w1", "w2"]);
    // Equal scores: newest first.
    expect(ids("placeholder")).toEqual(["w2", "w1"]);
  });

  it("adds a bonus when the query is the whole title", () => {
    const entry = index.works.find((item) => item.id === "w1")!;
    const exact = scoreEntry(entry, parseQuery("Placeholder river poem"))!;
    const partial = scoreEntry(entry, parseQuery("placeholder river"))!;
    expect(exact - partial).toBe(WEIGHTS.title + 2 + 4);
  });

  it("finds collections by title and description", () => {
    expect(ids("river", index.collections)).toEqual(["c1"]);
    expect(ids("fabricated", index.collections)).toEqual(["c1"]);
    expect(ids("series", index.collections)).toEqual(["c1"]);
  });

  it("returns nothing for an empty index or a too-short query", () => {
    expect(searchEntries([], parseQuery("river")).total).toBe(0);
    expect(searchEntries(index.works, parseQuery("r")).total).toBe(0);
  });

  it("shows at most 50 results and gives the total", () => {
    const many = buildSearchIndex(
      Array.from({ length: 60 }, (_, i) => row({ id: `m${i}`, title: `Placeholder ${i}` })),
      [],
    );
    const outcome = searchEntries(many.works, parseQuery("placeholder"));
    expect(outcome.results).toHaveLength(SEARCH_LIMITS.maxResults);
    expect(outcome.total).toBe(60);
  });
});

describe("runSearch", () => {
  const card = (id: string, extra: Partial<PublicationSummary> = {}): PublicationSummary => ({
    id,
    slug: id,
    form: "poetry",
    lang: "en",
    title: id,
    opening: [],
    publishedOn: "2026-12-01",
    href: `/works/${id}`,
    isPlaceholder: false,
    ...extra,
  });
  const shelf = (id: string): CollectionSummary => ({
    id,
    slug: id,
    kind: "series",
    form: "poetry",
    lang: "en",
    title: id,
    workCount: 0,
    tone: "ink",
    href: `/collections/${id}`,
    isPlaceholder: false,
  });

  it("returns only what the catalogue lists, as the catalogue's own cards", () => {
    const catalogue: Catalogue = {
      // w2 is no longer listed (for example unpublished): never a result.
      works: [card("w1"), card("w3", { isProtected: true })],
      selected: [],
      collections: [shelf("c1")],
    };
    const poems = runSearch(index, catalogue, parseQuery("poem"));
    expect(poems.works.map((work) => work.id)).toEqual(["w1", "w3"]);
    expect(poems.worksTotal).toBe(2);
    expect(poems.works[1]!.isProtected).toBe(true);
    const river = runSearch(index, catalogue, parseQuery("river"));
    expect(river.works.map((work) => work.id)).toEqual(["w1"]);
    expect(river.collections.map((item) => item.id)).toEqual(["c1"]);
    expect(river.collectionsTotal).toBe(1);
  });

  /* D10 filters: applied before scoring, so totals count only what the filters let through. */
  const filtered: Catalogue = {
    works: [card("w1"), card("w3", { form: "stories", lang: "ne", isProtected: true })],
    selected: [],
    collections: [shelf("c1")],
  };

  it("filters by form before scoring; counts follow the filters", () => {
    const stories = runSearch(index, filtered, parseQuery("poem"), {
      show: "stories",
    });
    expect(stories.works.map((work) => work.id)).toEqual(["w3"]);
    expect(stories.worksTotal).toBe(1);
    // A form narrows collections to that form too (c1 is poetry).
    expect(runSearch(index, filtered, parseQuery("river"), { show: "stories" })).toMatchObject({
      worksTotal: 0,
      collectionsTotal: 0,
    });
    expect(
      runSearch(index, filtered, parseQuery("river"), { show: "poetry" }).collections,
    ).toHaveLength(1);
  });

  it("Collections shows only collections; every search covers both languages (E3)", () => {
    const onlyCollections = runSearch(index, filtered, parseQuery("river"), {
      show: "collections",
    });
    expect(onlyCollections).toMatchObject({ worksTotal: 0, collectionsTotal: 1 });
    // w1 is English, w3 Nepali: both are found, whatever the page's language.
    const both = runSearch(index, filtered, parseQuery("poem"), NO_FILTERS);
    expect(both.works.map((work) => work.id).sort()).toEqual(["w1", "w3"]);
  });
});

describe("search filters (D10)", () => {
  it("accepts only allow-listed values; anything else reads as all", () => {
    expect(parseFilters({ show: "manga" })).toEqual({ show: "manga" });
    expect(parseFilters({})).toEqual(NO_FILTERS);
    expect(parseFilters({ show: "drafts" })).toEqual(NO_FILTERS);
    expect(parseFilters({ show: "<script>" })).toEqual(NO_FILTERS);
    expect(parseFilters({ show: "POETRY" })).toEqual(NO_FILTERS);
  });

  it("uses the first value of a repeated parameter, like q", () => {
    expect(parseFilters({ show: ["stories", "manga"] })).toEqual({ show: "stories" });
    expect(parseFilters({ show: ["nope", "manga"] })).toEqual(NO_FILTERS);
  });

  it("builds addresses without default values, so a plain search stays ?q= only", () => {
    expect(searchHref("river", NO_FILTERS)).toBe("/search?q=river");
    expect(searchHref("", NO_FILTERS)).toBe("/search");
    expect(searchHref("नदी", { show: "poetry" })).toBe(
      `/search?q=${encodeURIComponent("नदी")}&show=poetry`,
    );
  });

  it("See all appears only with more than six eligible works (SEARCH-05)", () => {
    for (const count of [0, 1, 6]) expect(seeAllHref("all", count)).toBeNull();
    expect(seeAllHref("all", 7)).toBe("/latest");
    expect(seeAllHref("poetry", 6)).toBeNull();
    expect(seeAllHref("poetry", 7)).toBe("/poetry");
    expect(seeAllHref("manga", 40)).toBe("/manga");
    // Collections already lists every collection.
    expect(seeAllHref("collections", 50)).toBeNull();
  });

  it("ignores an old language parameter (E3: both languages are always searched)", () => {
    expect(parseFilters({ show: "poetry", lang: "ne" } as never)).toEqual({ show: "poetry" });
    expect(parseFilters({ lang: "fr" } as never)).toEqual(NO_FILTERS);
  });
});

/* ── Measured cost (FR-22 plan section 6: verified, not assumed) ─────────────────────── */

describe("cost of a search", () => {
  // A catalogue larger than expected for V1: 1,000 works with 400-character descriptions.
  const words = ["नदी", "साँझ", "बत्ती", "river", "lamp", "stone", "पहाड", "evening"];
  const big = buildSearchIndex(
    Array.from({ length: 1000 }, (_, i) =>
      row({
        id: `b${i}`,
        lang: i % 2 ? "ne" : "en",
        title: `Placeholder ${words[i % 8]} ${i}`,
        subtitle: i % 3 ? `Placeholder subtitle ${words[(i + 3) % 8]}` : null,
        excerpt: `${"प्लेसहोल्डर परिचय ".repeat(20)} ${words[(i + 5) % 8]}`.slice(0, 400),
        published_at: new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString(),
      }),
    ),
    [],
  );

  it("searches 1,000 entries in a few milliseconds", () => {
    const queries = ["river", "नदी साँझ", '"placeholder subtitle"', "zzz", "प्लेसहोल्डर lamp"];
    for (const query of queries) searchEntries(big.works, parseQuery(query)); // warm up
    const rounds = 50;
    const start = performance.now();
    for (let i = 0; i < rounds; i += 1) {
      for (const query of queries) searchEntries(big.works, parseQuery(query));
    }
    const perSearch = (performance.now() - start) / (rounds * queries.length);
    const indexBytes = Buffer.byteLength(JSON.stringify(big), "utf8");
    console.warn(
      `[measure] search: ${perSearch.toFixed(3)} ms per query over 1,000 works; index ${(indexBytes / 1024).toFixed(0)} KB as UTF-8 JSON`,
    );
    // Generous bound for slow CI runners; the measured value is reported above.
    expect(perSearch).toBeLessThan(25);
  });
});
