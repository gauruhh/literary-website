import { describe, expect, it } from "vitest";
import { placeholderCollections, placeholderWorks } from "@/lib/content/placeholder";

/**
 * CLAUDE.md rule 1: fixtures must never pass for real literature. Every fixture must be flagged
 * and visibly labelled as a placeholder in its own language.
 */
const LABEL = /Placeholder|नमुना/;

describe("placeholder fixtures", () => {
  it("are all flagged as placeholders", () => {
    expect(placeholderWorks.every((w) => w.isPlaceholder)).toBe(true);
    expect(placeholderCollections.every((c) => c.isPlaceholder)).toBe(true);
  });

  it("carry a placeholder label in every title", () => {
    for (const item of [...placeholderWorks, ...placeholderCollections]) {
      expect(item.title, item.id).toMatch(LABEL);
    }
  });

  it("use only lorem ipsum or labelled Nepali sample text in openings", () => {
    for (const work of placeholderWorks) {
      const text = work.opening.join(" ");
      const marker = work.lang === "en" ? /Lorem ipsum/ : /नमुना/;
      expect(text, work.id).toMatch(marker);
    }
  });

  it("have unique ids and slugs", () => {
    const ids = placeholderWorks.map((w) => w.id);
    const slugs = placeholderWorks.map((w) => w.slug);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
