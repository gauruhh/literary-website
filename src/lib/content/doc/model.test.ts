import { describe, expect, it } from "vitest";
import { PLACEHOLDER_DOC, PLACEHOLDER_VERSE_EN, PLACEHOLDER_VERSE_NE } from "./fixtures";
import {
  LIMITS,
  canonicalJson,
  docFigures,
  docFootnotes,
  docToPlainText,
  figureReady,
  isSafeHref,
  parseLiteraryDoc,
  type LiteraryDoc,
} from "./model";

const verseDoc = (text: string) => ({
  type: "doc",
  content: [{ type: "verse", content: [{ type: "text", text }] }],
});

function expectOk(input: unknown): LiteraryDoc {
  const result = parseLiteraryDoc(input);
  if (!result.ok) throw new Error(`Rejected: ${result.error} ${result.issues.join("; ")}`);
  return result.doc;
}

function expectRejected(input: unknown) {
  const result = parseLiteraryDoc(input);
  expect(result.ok).toBe(false);
  return result;
}

describe("literary document model: fidelity (golden)", () => {
  it("keeps Nepali verse byte for byte: indentation, tabs, stanzas, danda, conjuncts", () => {
    const doc = expectOk(verseDoc(PLACEHOLDER_VERSE_NE));
    expect(doc).toEqual(verseDoc(PLACEHOLDER_VERSE_NE));
    expect(docToPlainText(doc)).toBe(PLACEHOLDER_VERSE_NE);
    // Spot checks on what must never change.
    const text = docToPlainText(doc);
    expect(text).toContain("\n    नमुना पङ्क्ति २");
    expect(text).toContain("\n\tनमुना");
    expect(text).toContain("।  \n"); // trailing spaces kept
    expect(text).toContain("\n\n\n"); // two blank lines kept
    expect(text).toContain("क्\u200Dष"); // ZWJ kept
    expect(text).toContain("द्\u200Cव"); // ZWNJ kept
    expect(text).toContain("॥१॥");
  });

  it("keeps English verse and the whole placeholder document unchanged", () => {
    expect(docToPlainText(expectOk(verseDoc(PLACEHOLDER_VERSE_EN)))).toBe(PLACEHOLDER_VERSE_EN);
    expect(expectOk(PLACEHOLDER_DOC)).toEqual(PLACEHOLDER_DOC);
    expect(expectOk(JSON.stringify(PLACEHOLDER_DOC))).toEqual(PLACEHOLDER_DOC);
  });

  it("changes nothing but Unicode normalisation (NFD → NFC)", () => {
    const decomposed = "Café — résumé";
    const doc = expectOk(verseDoc(decomposed));
    expect(docToPlainText(doc)).toBe(decomposed.normalize("NFC"));
    expect(docToPlainText(doc)).not.toBe(decomposed);
  });

  it("accepts an empty document (a new draft)", () => {
    expect(expectOk({ type: "doc", content: [] })).toEqual({ type: "doc", content: [] });
    expect(expectOk({ type: "doc" })).toEqual({ type: "doc" });
  });
});

describe("literary document model: allow-list (ST-12)", () => {
  it("rejects unknown node types, unknown marks and unknown keys", () => {
    expectRejected({ type: "doc", content: [{ type: "image", attrs: { src: "x" } }] });
    expectRejected({ type: "doc", content: [{ type: "codeBlock" }] });
    expectRejected({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "code" }] }] },
      ],
    });
    expectRejected({ type: "doc", content: [{ type: "paragraph", attrs: { style: "x" } }] });
    expectRejected({ type: "doc", content: [], html: "<script>" });
    expectRejected({ type: "paragraph" });
  });

  it("rejects javascript:, data: and protocol-relative links, accepts safe ones", () => {
    const linkDoc = (href: string) => ({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }],
        },
      ],
    });
    for (const href of [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      " javascript:alert(1)",
      "java\tscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:x",
      "//evil.example",
      "/\\evil.example",
      "",
    ]) {
      expectRejected(linkDoc(href));
      expect(isSafeHref(href)).toBe(false);
    }
    for (const href of [
      "https://example.org/a?b#c",
      "http://example.org",
      "mailto:a@b.co",
      "/en/poetry",
    ]) {
      expectOk(linkDoc(href));
    }
  });

  it("keeps marks and nodes in their allowed places", () => {
    // Links are not allowed in verse; verse text may not hold footnotes or breaks.
    expectRejected({
      type: "doc",
      content: [
        {
          type: "verse",
          content: [
            { type: "text", text: "x", marks: [{ type: "link", attrs: { href: "https://a.b" } }] },
          ],
        },
      ],
    });
    expectRejected({ type: "doc", content: [{ type: "verse", content: [{ type: "hardBreak" }] }] });
    // Headings are level 2 or 3; dedications hold paragraphs only.
    expectRejected({ type: "doc", content: [{ type: "heading", attrs: { level: 1 } }] });
    expectRejected({
      type: "doc",
      content: [{ type: "dedication", content: [{ type: "verse", content: [] }] }],
    });
    expectRejected({ type: "doc", content: [{ type: "epigraph", content: [] }] });
    // Duplicate marks.
    expectRejected({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "x", marks: [{ type: "bold" }, { type: "bold" }] }],
        },
      ],
    });
  });

  it("rejects control characters, line feeds in prose, empty text and empty notes", () => {
    expectRejected(verseDoc("bell\u0007"));
    expectRejected(verseDoc("nul\u0000"));
    expectRejected(verseDoc(""));
    expectRejected({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "two\nlines" }] }],
    });
    expectRejected({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "footnote", attrs: { note: "   " } }] }],
    });
  });

  it("stores footnotes as written and lists them in order", () => {
    const doc = expectOk({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "x" },
            { type: "footnote", attrs: { note: "  first  " } },
            { type: "footnote", attrs: { note: "second" } },
          ],
        },
      ],
    });
    expect(docFootnotes(doc)).toEqual(["  first  ", "second"]);
    expect(docToPlainText(doc)).toBe("x");
  });

  it("refuses oversized, non-JSON and non-object input", () => {
    expect(parseLiteraryDoc("x".repeat(LIMITS.docChars + 1))).toMatchObject({ error: "too_large" });
    expect(parseLiteraryDoc("{not json")).toMatchObject({ error: "invalid_json" });
    expect(parseLiteraryDoc(null)).toMatchObject({ error: "invalid_document" });
    expect(parseLiteraryDoc([])).toMatchObject({ error: "invalid_document" });
  });
});

describe("docToPlainText", () => {
  it("separates blocks with a blank line and turns hard breaks into line feeds", () => {
    expect(docToPlainText(expectOk(PLACEHOLDER_DOC))).toMatchSnapshot();
  });
});

describe("canonicalJson", () => {
  it("ignores key order but keeps array order and text exactly", () => {
    const a = {
      type: "doc",
      content: [{ type: "verse", content: [{ type: "text", text: "  x\n\ny " }] }],
    };
    const b = {
      content: [{ content: [{ text: "  x\n\ny ", type: "text" }], type: "verse" }],
      type: "doc",
    };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(canonicalJson({ content: [1, 2] })).not.toBe(canonicalJson({ content: [2, 1] }));
    expect(canonicalJson({ text: "x " })).not.toBe(canonicalJson({ text: "x" }));
  });
});

describe("figure (FR-07)", () => {
  const id = "0f000000-0000-4000-8000-000000000001";
  const fig = (attrs: Record<string, unknown>, content?: unknown[]) => ({
    type: "doc",
    content: [{ type: "figure", attrs, ...(content ? { content } : {}) }],
  });

  it("accepts an image with alt text and a caption with bold, italic, links and line breaks", () => {
    const doc = expectOk(
      fig({ mediaId: id, alt: "Placeholder description", decorative: false }, [
        { type: "text", text: "Placeholder ", marks: [{ type: "italic" }] },
        { type: "hardBreak" },
        { type: "text", text: "caption", marks: [{ type: "link", attrs: { href: "/en" } }] },
      ]),
    );
    expect(docFigures(doc)).toEqual([
      { mediaId: id, alt: "Placeholder description", decorative: false },
    ]);
    expect(docToPlainText(doc)).toBe("Placeholder \ncaption");
    expect(docToPlainText(doc, { captions: false })).toBe("");
  });

  it("allows empty alt text while drafting; figureReady decides publication (F1)", () => {
    expectOk(fig({ mediaId: id, alt: "", decorative: false }));
    expect(figureReady({ alt: "", decorative: false })).toBe(false);
    expect(figureReady({ alt: "   ", decorative: false })).toBe(false);
    expect(figureReady({ alt: "Placeholder", decorative: false })).toBe(true);
    expect(figureReady({ alt: "", decorative: true })).toBe(true);
    expect(figureReady({ alt: "Placeholder", decorative: true })).toBe(false);
  });

  it("rejects a missing or malformed image reference, unknown attributes, notes and unsafe links", () => {
    expectRejected(fig({ alt: "x", decorative: false }));
    expectRejected(fig({ mediaId: "https://example.test/a.png", alt: "x", decorative: false }));
    expectRejected(fig({ mediaId: id, alt: "x", decorative: false, src: "/a.png" }));
    expectRejected(fig({ mediaId: id, alt: "line\nfeed", decorative: false }));
    expectRejected(fig({ mediaId: id, alt: "x".repeat(LIMITS.altChars + 1), decorative: false }));
    expectRejected(
      fig({ mediaId: id, alt: "x", decorative: false }, [
        { type: "footnote", attrs: { note: "n" } },
      ]),
    );
    expectRejected(
      fig({ mediaId: id, alt: "x", decorative: false }, [
        {
          type: "text",
          text: "x",
          marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
        },
      ]),
    );
  });

  it("is top-level only (not inside an epigraph or dedication)", () => {
    expectRejected({
      type: "doc",
      content: [
        {
          type: "epigraph",
          content: [{ type: "figure", attrs: { mediaId: id, alt: "x", decorative: false } }],
        },
      ],
    });
  });

  it("normalises alt text to NFC", () => {
    const doc = expectOk(fig({ mediaId: id, alt: "é", decorative: false }));
    expect(docFigures(doc)[0]?.alt).toBe("é");
  });
});
