import { describe, expect, it } from "vitest";
import {
  inLanguage,
  ogLocale,
  pageAlternates,
  schemaType,
  serializeJsonLd,
  translationLd,
} from "./metadata";

describe("search and sharing metadata (Phase 4 R5)", () => {
  it("names this page as canonical and links the same page in each language", () => {
    expect(pageAlternates("en", "/works/a-poem")).toEqual({
      canonical: "/en/works/a-poem",
      languages: {
        ne: "/ne/works/a-poem",
        en: "/en/works/a-poem",
        "x-default": "/ne/works/a-poem",
      },
    });
    expect(pageAlternates("ne", "/").canonical).toBe("/ne");
  });

  it("maps locales and forms", () => {
    expect(ogLocale("ne")).toBe("ne_NP");
    expect(ogLocale("en")).toBe("en_US");
    expect(schemaType("poem")).toBe("CreativeWork");
    expect(schemaType("story")).toBe("ShortStory");
    expect(schemaType("essay")).toBe("Article");
    expect(schemaType("manga")).toBe("ComicStory");
    expect(schemaType("pdf")).toBe("DigitalDocument");
    expect(inLanguage("mixed")).toEqual(["ne", "en"]);
  });

  it("serializes JSON-LD so a title cannot end the script element", () => {
    const separators = String.fromCharCode(0x2028, 0x2029);
    const name = `</script><script>alert(1)</script> & ${separators} नमुना`;
    const text = serializeJsonLd({ name });
    expect(text).not.toMatch(new RegExp(`[<>&${separators}]`));
    expect(text).toContain(`${String.fromCharCode(92)}u003c/script`);
    expect(JSON.parse(text)).toEqual({ name });
  });
});

describe("translationLd (FR-19, T3)", () => {
  const url = (slug: string) => `https://example.test/en/works/${slug}`;
  const original = {
    slug: "placeholder-ne",
    kind: "poem",
    lang: "ne",
    title: "Placeholder NE",
    original: true,
  };
  const translation = {
    slug: "placeholder-en",
    kind: "poem",
    lang: "en",
    title: "Placeholder EN",
    original: false,
  };

  it("lists the translations on the original", () => {
    expect(translationLd(true, [translation], url)).toEqual({
      workTranslation: [
        {
          "@type": schemaType("poem"),
          name: "Placeholder EN",
          inLanguage: inLanguage("en"),
          url: url("placeholder-en"),
        },
      ],
    });
  });

  it("names the original on a translation, and nothing for siblings alone", () => {
    expect(translationLd(false, [original, translation], url)).toEqual({
      translationOfWork: {
        "@type": schemaType("poem"),
        name: "Placeholder NE",
        inLanguage: inLanguage("ne"),
        url: url("placeholder-ne"),
      },
    });
    expect(translationLd(false, [translation], url)).toEqual({});
    expect(translationLd(true, [], url)).toEqual({});
  });
});
