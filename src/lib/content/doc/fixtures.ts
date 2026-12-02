/**
 * PLACEHOLDER FIXTURES. NOT LITERATURE (CLAUDE.md rule 1).
 *
 * Synthetic text that exercises what verse fidelity needs: leading spaces and tabs, blank-line
 * stanzas, trailing spaces, the danda (।) and double danda (॥), conjuncts with ZWJ/ZWNJ, and a
 * mix of Nepali and English. Nepali lines read "नमुना पङ्क्ति … (placeholder)" ("sample
 * line"). The owner's real texts are used only for the fidelity review (Phase 7).
 */

export const PLACEHOLDER_VERSE_NE = [
  "नमुना पङ्क्ति १ — यहाँ लेखकको पाठ आउनेछ ।",
  "    नमुना पङ्क्ति २ (चार खाली ठाउँ) ।",
  "\tनमुना पङ्क्ति ३ (ट्याब) ॥",
  "",
  "नमुना पङ्क्ति ४: क्\u200Dष, द्\u200Cव, श्र, त्र ।  ",
  "        नमुना पङ्क्ति ५ (आठ खाली ठाउँ) ॥१॥",
  "",
  "",
  "नमुना पङ्क्ति ६ — placeholder line in English, mixed ।",
].join("\n");

export const PLACEHOLDER_VERSE_EN = [
  "Placeholder line one,",
  "  placeholder line two (two spaces),",
  "",
  "    placeholder line three — after a stanza break.",
].join("\n");

/** A document using every node and mark the model allows. */
export const PLACEHOLDER_DOC = {
  type: "doc",
  content: [
    {
      type: "epigraph",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "नमुना उद्धरण (placeholder)" }] },
        { type: "paragraph", content: [{ type: "text", text: "— नमुना स्रोत" }] },
      ],
    },
    {
      type: "dedication",
      content: [{ type: "paragraph", content: [{ type: "text", text: "नमुना समर्पण" }] }],
    },
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "नमुना शीर्षक" }] },
    { type: "verse", content: [{ type: "text", text: PLACEHOLDER_VERSE_NE }] },
    { type: "sectionBreak" },
    {
      type: "verse",
      content: [
        { type: "text", text: "Placeholder ", marks: [{ type: "italic" }] },
        { type: "text", text: PLACEHOLDER_VERSE_EN.slice(12) },
      ],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Lorem ipsum " },
        { type: "text", text: "dolor", marks: [{ type: "bold" }] },
        { type: "text", text: " sit amet" },
        { type: "footnote", attrs: { note: "नमुना टिप्पणी — placeholder note." } },
        { type: "hardBreak" },
        {
          type: "text",
          text: "consectetur",
          marks: [{ type: "link", attrs: { href: "https://example.org/" } }],
        },
      ],
    },
    { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Placeholder" }] },
    { type: "pullQuote", content: [{ type: "text", text: "नमुना उद्धरण" }] },
    { type: "paragraph" },
  ],
} as const;
