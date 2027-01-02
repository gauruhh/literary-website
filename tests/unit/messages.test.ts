import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import ne from "../../messages/ne.json";

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") acc[path] = value;
    else Object.assign(acc, flatten(value, path));
    return acc;
  }, {});
}

const flatEn = flatten(en);
const flatNe = flatten(ne);

describe("interface messages (FR-19)", () => {
  it("Nepali and English define exactly the same keys", () => {
    expect(Object.keys(flatNe).sort()).toEqual(Object.keys(flatEn).sort());
  });

  it("has no empty strings", () => {
    for (const [key, value] of [...Object.entries(flatEn), ...Object.entries(flatNe)]) {
      expect(value.trim(), key).not.toBe("");
    }
  });

  // Sample values for every placeholder argument used in the message files.
  const SAMPLE = {
    minutes: 3,
    count: 2,
    number: 0,
    lang: "x",
    date: "x",
    title: "x",
    // MangaReader: filled in by the reader (raw texts, locale digits).
    page: "1",
    total: "2",
    first: "1",
    last: "2",
    // Account (Phase 5 C1).
    email: "x",
    name: "x",
    // The chapter's browser tab (branding, 2026-12-28).
    work: "x",
    // Search (FR-22).
    query: "x",
    shown: 1,
    max: 8,
    // Search filters (D10, P7-4).
    show: "poetry",
    // Decisions about an account, and texts with links inside (the owner's designs, 2026-12-28).
    days: "7",
    time: "9 am",
    day: "4 January",
    terms: (words: unknown) => words,
    privacy: (words: unknown) => words,
    policy: (words: unknown) => words,
    help: (words: unknown) => words,
    // Policy versions, notices and help requests (2026-12-28).
    version: "2.0",
    reason: "x",
    reader: "x",
    ref: "GAU-2026-00125",
    status: "x",
    address: "x",
  };

  it("every message formats without error in its locale", () => {
    for (const [locale, tree, flat] of [
      ["en", en, flatEn],
      ["ne", ne, flatNe],
    ] as const) {
      const errors: string[] = [];
      const t = createTranslator({
        locale,
        messages: tree,
        onError: (error) => errors.push(`${locale}: ${error.message}`),
      });
      for (const key of Object.keys(flat)) {
        (t as unknown as (key: string, values: object) => string)(key, SAMPLE);
      }
      expect(errors).toEqual([]);
    }
  });

  it("formats counts with Devanagari digits in Nepali", () => {
    const t = createTranslator({ locale: "ne", messages: ne, namespace: "Work" });
    expect(t("minutes", { minutes: 12 })).toBe("१२ मिनेट पठन");
  });
});
