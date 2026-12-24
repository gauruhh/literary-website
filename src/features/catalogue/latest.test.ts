import { describe, expect, it } from "vitest";
import type { PublicationSummary } from "@/lib/content/types";
import { latestHref, latestWorks, parseLatestFilter } from "./latest";

const work = (id: string, form: PublicationSummary["form"]): PublicationSummary => ({
  id,
  slug: id,
  form,
  lang: "en",
  title: `Placeholder ${id}`,
  opening: [],
  publishedOn: "2026-12-01",
  href: `/works/${id}`,
  isPlaceholder: true,
});

describe("recently published (P7-4)", () => {
  it("reads the filter from an allow-list; anything else is all", () => {
    expect(parseLatestFilter("poetry")).toBe("poetry");
    expect(parseLatestFilter("manga")).toBe("manga");
    expect(parseLatestFilter(["stories", "manga"])).toBe("stories");
    for (const bad of [undefined, "", "collections", "Poetry", "bogus", 3, {}, []]) {
      expect(parseLatestFilter(bad)).toBe("all");
    }
  });

  it("keeps the catalogue's newest-first order, all or one form", () => {
    const works = [work("a", "poetry"), work("b", "manga"), work("c", "poetry")];
    expect(latestWorks(works, "all").map((w) => w.id)).toEqual(["a", "b", "c"]);
    expect(latestWorks(works, "poetry").map((w) => w.id)).toEqual(["a", "c"]);
    expect(latestWorks(works, "writings")).toEqual([]);
  });

  it("leaves the default out of the address", () => {
    expect(latestHref("all")).toBe("/latest");
    expect(latestHref("writings")).toBe("/latest?show=writings");
  });
});
