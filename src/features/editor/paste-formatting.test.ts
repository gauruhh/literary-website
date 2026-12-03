import { describe, expect, it } from "vitest";
import { describeRisks, formattingAtRisk, normalizeLineEnds } from "./paste-formatting";

// All text is labelled placeholder (CLAUDE.md rule 1).
const LIVE_CHECK = [
  "नमुना पङ्क्ति १ (placeholder)",
  "    नमुना पङ्क्ति २ — चार खाली ठाउँ",
  "\tनमुना पङ्क्ति ३ — ट्याब ॥",
  "",
  "placeholder line four",
].join("\n");

describe("formattingAtRisk", () => {
  it("flags the live-check verse (indentation, tab, stanza break)", () => {
    expect(formattingAtRisk(LIVE_CHECK).sort()).toEqual(["blank-lines", "indentation", "tabs"]);
  });

  it("does not interrupt ordinary pastes", () => {
    expect(formattingAtRisk("placeholder single line")).toEqual([]);
    expect(formattingAtRisk("    placeholder single indented line")).toEqual([]);
    expect(formattingAtRisk("placeholder line\n")).toEqual([]);
    // Prose copied from a page: paragraphs separated by single blank lines.
    expect(
      formattingAtRisk("Placeholder paragraph one.\n\nPlaceholder paragraph two.\n\nThree."),
    ).toEqual([]);
    expect(formattingAtRisk("नमुना अनुच्छेद एक।\r\n\r\nनमुना अनुच्छेद दुई॥")).toEqual([]);
    // Lines without blank lines or special whitespace stay separate paragraphs, unchanged.
    expect(formattingAtRisk("placeholder one\nplaceholder two\nनमुना तीन")).toEqual([]);
  });

  it("flags several blank lines in a row, even between prose paragraphs", () => {
    expect(formattingAtRisk("Placeholder one.\n\n\nPlaceholder two.")).toEqual(["blank-lines"]);
  });

  it("flags stanza breaks in Nepali, English and mixed text", () => {
    expect(formattingAtRisk("नमुना १\nनमुना २\n\nनमुना ३")).toEqual(["blank-lines"]);
    expect(formattingAtRisk("placeholder a\nplaceholder b\n\nplaceholder c")).toEqual([
      "blank-lines",
    ]);
    expect(formattingAtRisk("नमुना line one\nplaceholder पङ्क्ति दुई\n\n— ॥ ।")).toEqual([
      "blank-lines",
    ]);
  });

  it("flags leading, trailing and inner runs of spaces, tabs, and whitespace-only lines", () => {
    expect(formattingAtRisk("placeholder\n  indented")).toEqual(["indentation"]);
    expect(formattingAtRisk("placeholder   \nnext")).toEqual(["line-end-spaces"]);
    expect(formattingAtRisk("placeholder a    b\nnext")).toEqual(["spaces"]);
    expect(formattingAtRisk("placeholder\ta\nnext")).toEqual(["tabs"]);
    expect(formattingAtRisk("placeholder\n   \nnext")).toEqual(["line-end-spaces"]);
  });

  it("treats Windows and old Mac line ends like line feeds", () => {
    expect(formattingAtRisk(LIVE_CHECK.replace(/\n/g, "\r\n")).sort()).toEqual([
      "blank-lines",
      "indentation",
      "tabs",
    ]);
    expect(normalizeLineEnds("a\r\nb\rc\nd")).toBe("a\nb\nc\nd");
  });

  it("never alters Devanagari or punctuation when normalising line ends", () => {
    const text = "क्ष त्र ज्ञ — “placeholder” ‘x’ … ॥ ।\r\nनमुना";
    expect(normalizeLineEnds(text)).toBe("क्ष त्र ज्ञ — “placeholder” ‘x’ … ॥ ।\nनमुना");
  });
});

describe("describeRisks", () => {
  it("lists the kinds in plain English", () => {
    expect(describeRisks(["blank-lines"])).toBe("blank lines between lines");
    expect(describeRisks(["blank-lines", "indentation", "tabs"])).toBe(
      "blank lines between lines, indented lines and tabs",
    );
  });
});
