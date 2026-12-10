import { describe, expect, it } from "vitest";
import { inLanguage, ogLocale, pageAlternates, schemaType, serializeJsonLd } from "./metadata";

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
