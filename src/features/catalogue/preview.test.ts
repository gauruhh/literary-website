import { describe, expect, it } from "vitest";
import { firstStanza, openingLines, poemPreview, toPublication } from "./catalogue";

// Fabricated, labelled placeholder lines only (CLAUDE.md rule 1).
const verse = (text: string) => ({
  type: "doc",
  content: [{ type: "verse", content: [{ type: "text", text }] }],
});
const poem = (opening: string[]) => ({ form: "poetry" as const, opening });

describe("poem previews (P7-5 Batch B)", () => {
  it("keeps indentation and spacing exactly as written", () => {
    const lines = openingLines(
      verse("    indented placeholder\n\tplaceholder  with  spaces"),
      null,
    );
    expect(poemPreview(poem(lines))).toEqual([
      "    indented placeholder",
      "\tplaceholder  with  spaces",
    ]);
  });

  it("shows at most two lines of the first stanza", () => {
    const lines = openingLines(verse("placeholder 1\nplaceholder 2\nplaceholder 3"), null);
    expect(poemPreview(poem(lines))).toEqual(["placeholder 1", "placeholder 2"]);
  });

  it("a one-line stanza gives one line, never joined to the next stanza", () => {
    const lines = openingLines(verse("placeholder alone\n\nplaceholder next stanza"), null);
    expect(poemPreview(poem(lines))).toEqual(["placeholder alone"]);
    // Two verse blocks: the second is another stanza.
    const twoBlocks = {
      type: "doc",
      content: [
        { type: "verse", content: [{ type: "text", text: "placeholder first block" }] },
        { type: "verse", content: [{ type: "text", text: "placeholder second block" }] },
      ],
    };
    expect(poemPreview(poem(openingLines(twoBlocks, null)))).toEqual(["placeholder first block"]);
  });

  it("skips blank lines before the first stanza; a line of spaces is a stanza break", () => {
    expect(firstStanza(["", "   ", "placeholder a", "placeholder b"])).toEqual([
      "placeholder a",
      "placeholder b",
    ]);
    expect(firstStanza(["placeholder a", "  ", "placeholder b"])).toEqual(["placeholder a"]);
    expect(firstStanza(["", " "])).toEqual([]);
  });

  it("a short poem and a long line stay whole; nothing is added", () => {
    expect(poemPreview(poem(openingLines(verse("placeholder short"), null)))).toEqual([
      "placeholder short",
    ]);
    const long = `placeholder ${"long line ".repeat(30).trim()}`;
    const preview = poemPreview(poem(openingLines(verse(`${long}\nplaceholder 2`), null)));
    expect(preview).toEqual([long, "placeholder 2"]);
    expect(preview.join("")).not.toMatch(/…|\.\.\./);
  });

  it("mixed Nepali and English lines are kept as written", () => {
    const text = "नमुना पङ्क्ति (placeholder line)\n  placeholder पङ्क्ति दुई";
    expect(poemPreview(poem(openingLines(verse(text), null)))).toEqual(text.split("\n"));
  });

  it("the owner's excerpt comes first: its first one or two lines, also with Windows line ends", () => {
    const lines = openingLines(
      verse("placeholder body"),
      "placeholder excerpt 1\r\n  placeholder excerpt 2\r\nplaceholder excerpt 3",
    );
    expect(poemPreview(poem(lines))).toEqual(["placeholder excerpt 1", "  placeholder excerpt 2"]);
    const stanza = openingLines(null, "placeholder excerpt alone\n\nplaceholder excerpt next");
    expect(poemPreview(poem(stanza))).toEqual(["placeholder excerpt alone"]);
  });

  it("only poems have a preview", () => {
    expect(poemPreview({ form: "stories", opening: ["placeholder prose"] })).toEqual([]);
  });

  it("a protected poem: no text of the work, only the owner's public description, if any", () => {
    const base = {
      id: "00000000-0000-4000-8000-000000000001",
      slug: "placeholder-protected",
      kind: "poem",
      lang: "en",
      title: "Placeholder protected poem",
      published_at: "2026-12-17T00:00:00Z",
      featured_rank: null,
      chapter_count: null,
      access_level: "protected" as const,
      // C7: the catalogue never returns a protected work's text.
      published_doc: null,
    };
    const without = toPublication({ ...base, excerpt: null })!;
    expect(poemPreview(without)).toEqual([]);
    const described = toPublication({ ...base, excerpt: "Placeholder public description" })!;
    expect(poemPreview(described)).toEqual(["Placeholder public description"]);
  });
});
