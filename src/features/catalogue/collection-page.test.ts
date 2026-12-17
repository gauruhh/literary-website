import { describe, expect, it } from "vitest";
import type { PublicationSummary } from "@/lib/content/types";
import { collectionEntries, collectionLook, startReadingHref } from "./collection-page";

/* Fabricated placeholder records only. */
const listed = (id: string, extra: Partial<PublicationSummary> = {}): PublicationSummary => ({
  id,
  slug: `placeholder-${id}`,
  form: "poetry",
  lang: "en",
  title: `Placeholder ${id}`,
  opening: [],
  publishedOn: "2026-12-17",
  href: `/works/placeholder-${id}`,
  isPlaceholder: true,
  ...extra,
});
const embed = (id: string) => ({
  slug: `placeholder-${id}`,
  title: `Placeholder ${id}`,
  kind: "poem",
  lang: "en",
});

describe("collection page (P7-5 Batch B)", () => {
  it("keeps the author's order and shows a protected work by its catalogue fields only", () => {
    const catalogue = {
      works: [listed("c"), listed("locked", { isProtected: true }), listed("a")],
    };
    const entries = collectionEntries(
      [
        { id: "a", work: embed("a") },
        { id: "locked", work: null },
        { id: "c", work: embed("c") },
      ],
      catalogue,
    );
    expect(entries.map((entry) => entry.work.id)).toEqual(["a", "locked", "c"]);
    expect(entries.every((entry) => entry.detailed)).toBe(true);
    expect(entries[1]!.work.isProtected).toBe(true);
    expect(entries[1]!.work.opening).toEqual([]);
  });

  it("an entry neither listed nor readable never appears", () => {
    expect(collectionEntries([{ id: "gone", work: null }], { works: [] })).toEqual([]);
  });

  it("without the catalogue: public entries by title and address, protected ones left out", () => {
    const entries = collectionEntries(
      [
        { id: "locked", work: null },
        { id: "a", work: embed("a") },
      ],
      null,
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      detailed: false,
      work: { id: "a", href: "/works/placeholder-a", form: "poetry", title: "Placeholder a" },
    });
  });

  it("Start reading opens the first entry every visitor can open", () => {
    const catalogue = {
      works: [listed("locked", { isProtected: true }), listed("b"), listed("c")],
    };
    const entries = collectionEntries(
      [
        { id: "locked", work: null },
        { id: "b", work: embed("b") },
        { id: "c", work: embed("c") },
      ],
      catalogue,
    );
    expect(startReadingHref(entries)).toBe("/works/placeholder-b");
    expect(startReadingHref(entries.slice(0, 1))).toBeNull();
    expect(startReadingHref([])).toBeNull();
  });

  it("the cover's tone follows the collection's catalogue card, ink without one", () => {
    const collections = [{ id: "s1", tone: "parchment" as const }];
    expect(collectionLook("s1", { collections } as never).tone).toBe("parchment");
    expect(collectionLook("other", { collections } as never).tone).toBe("ink");
    expect(collectionLook("s1", null).tone).toBe("ink");
  });
});
