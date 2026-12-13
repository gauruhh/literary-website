import { z } from "zod";

/**
 * The literary document model (ADR-004, ADR-025): an allow-listed subset of ProseMirror JSON.
 *
 * Shared by the editor (src/features/editor) and the server (Server Actions validate every
 * save with parseLiteraryDoc; ST-12). Anything not listed here is rejected, never "cleaned".
 * Text is stored exactly as written; the only change ever made is Unicode NFC normalisation
 * (CLAUDE.md rule 2), which the database also requires.
 *
 *   doc          block*
 *   paragraph    inline*                  prose
 *   heading      inline*   level 2 | 3    (the work's title is the h1)
 *   verse        text*     exact text: leading spaces, tabs, line breaks and blank-line
 *                          stanzas are kept byte for byte; bold/italic only
 *   epigraph     (paragraph | verse)+     attribution is written as the last line
 *   dedication   paragraph+
 *   pullQuote    inline*
 *   sectionBreak (empty)                  a scene/section break ornament
 *   figure       caption inline*         an image of the media library (FR-07): attrs mediaId
 *                                          (image original), alt, decorative
 *   inline       text | hardBreak | footnote
 *   footnote     (empty)   note: plain text, max 2,000 characters
 *   marks        bold, italic, link (http, https, mailto or a site path)
 */

export const BLOCK_TYPES = [
  "paragraph",
  "heading",
  "verse",
  "epigraph",
  "dedication",
  "pullQuote",
  "sectionBreak",
  "figure",
] as const;
export const INLINE_TYPES = ["text", "hardBreak", "footnote"] as const;
export const MARK_TYPES = ["bold", "italic", "link"] as const;
export const NODE_TYPES = ["doc", ...BLOCK_TYPES, ...INLINE_TYPES] as const;

export const LIMITS = {
  /** Serialised JSON size of one document (a long chapter is well under this). */
  docChars: 900_000,
  blocks: 10_000,
  textChars: 200_000,
  footnoteChars: 2_000,
  hrefChars: 2_000,
  epigraphBlocks: 50,
  dedicationBlocks: 20,
  /** Alternative text of one figure (FR-07). */
  altChars: 1_000,
} as const;

// Control characters other than tab and line feed are never part of literature.
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F]/;
const CONTROL_OR_TAB_NEWLINE = /[\u0000-\u001F\u007F]/;

const nfc = (value: string) => value.normalize("NFC");

/** Plain text for prose and notes: no line feeds (use hardBreak), tabs allowed. */
const proseText = z
  .string()
  .min(1)
  .max(LIMITS.textChars)
  .refine((value) => !CONTROL.test(value) && !value.includes("\n"), "Invalid characters")
  .transform(nfc);

/** Verse text: exact, including line feeds and tabs. */
const verseText = z
  .string()
  .min(1)
  .max(LIMITS.textChars)
  .refine((value) => !CONTROL.test(value), "Invalid characters")
  .transform(nfc);

export function isSafeHref(href: string): boolean {
  if (href.length === 0 || href.length > LIMITS.hrefChars || CONTROL_OR_TAB_NEWLINE.test(href)) {
    return false;
  }
  if (href.startsWith("/")) return !href.startsWith("//") && !href.startsWith("/\\");
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:" || url.protocol === "mailto:";
  } catch {
    return false;
  }
}

const boldMark = z.strictObject({ type: z.literal("bold") });
const italicMark = z.strictObject({ type: z.literal("italic") });
const linkMark = z.strictObject({
  type: z.literal("link"),
  attrs: z.strictObject({ href: z.string().refine(isSafeHref, "Unsafe link") }),
});

const uniqueMarkTypes = (marks: { type: string }[]) =>
  new Set(marks.map((mark) => mark.type)).size === marks.length;

const proseMarks = z
  .array(z.discriminatedUnion("type", [boldMark, italicMark, linkMark]))
  .max(3)
  .refine(uniqueMarkTypes, "Duplicate mark");
const verseMarks = z
  .array(z.discriminatedUnion("type", [boldMark, italicMark]))
  .max(2)
  .refine(uniqueMarkTypes, "Duplicate mark");

const proseTextNode = z.strictObject({
  type: z.literal("text"),
  text: proseText,
  marks: proseMarks.optional(),
});
const verseTextNode = z.strictObject({
  type: z.literal("text"),
  text: verseText,
  marks: verseMarks.optional(),
});
const hardBreak = z.strictObject({ type: z.literal("hardBreak") });
const footnote = z.strictObject({
  type: z.literal("footnote"),
  attrs: z.strictObject({
    note: z
      .string()
      .max(LIMITS.footnoteChars)
      // Stored as written (never trimmed), but it must say something.
      .refine((value) => value.trim().length > 0, "Empty note")
      .refine((value) => !CONTROL.test(value), "Invalid characters")
      .transform(nfc),
  }),
});

const inline = z.discriminatedUnion("type", [proseTextNode, hardBreak, footnote]);
const inlineContent = z.array(inline).max(LIMITS.blocks).optional();

const paragraph = z.strictObject({ type: z.literal("paragraph"), content: inlineContent });
const heading = z.strictObject({
  type: z.literal("heading"),
  attrs: z.strictObject({ level: z.union([z.literal(2), z.literal(3)]) }),
  content: inlineContent,
});
const verse = z.strictObject({
  type: z.literal("verse"),
  content: z.array(verseTextNode).max(LIMITS.blocks).optional(),
});
const epigraph = z.strictObject({
  type: z.literal("epigraph"),
  content: z
    .array(z.discriminatedUnion("type", [paragraph, verse]))
    .min(1)
    .max(LIMITS.epigraphBlocks),
});
const dedication = z.strictObject({
  type: z.literal("dedication"),
  content: z.array(paragraph).min(1).max(LIMITS.dedicationBlocks),
});
const pullQuote = z.strictObject({ type: z.literal("pullQuote"), content: inlineContent });
const sectionBreak = z.strictObject({ type: z.literal("sectionBreak") });

/**
 * FR-07: an image from the site's own media library, with alternative text and an optional
 * caption (owner decisions F1, F2). `mediaId` names an image ORIGINAL; readers are served its
 * derived copies. Alt text may be empty while drafting; publication requires it unless the
 * image is explicitly decorative (then it must be empty). The caption takes paragraph text,
 * bold, italic, validated links and line breaks (no notes). Figures are top-level blocks.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const figure = z.strictObject({
  type: z.literal("figure"),
  attrs: z.strictObject({
    mediaId: z.string().regex(UUID),
    alt: z
      .string()
      .max(LIMITS.altChars)
      .refine((value) => !CONTROL_OR_TAB_NEWLINE.test(value), "Invalid characters")
      .transform(nfc),
    decorative: z.boolean(),
  }),
  content: z
    .array(z.discriminatedUnion("type", [proseTextNode, hardBreak]))
    .max(LIMITS.blocks)
    .optional(),
});

/** Whether a figure may be published (F1): meaningful alt text, or decorative with none. */
export function figureReady(attrs: { alt: string; decorative: boolean }): boolean {
  return attrs.decorative ? attrs.alt === "" : attrs.alt.trim().length > 0;
}

const block = z.discriminatedUnion("type", [
  paragraph,
  heading,
  verse,
  epigraph,
  dedication,
  pullQuote,
  sectionBreak,
  figure,
]);

export const literaryDocSchema = z.strictObject({
  type: z.literal("doc"),
  content: z.array(block).max(LIMITS.blocks).optional(),
});

export type LiteraryDoc = z.output<typeof literaryDocSchema>;
export type LiteraryBlock = z.output<typeof block>;
export type LiteraryInline = z.output<typeof inline>;

export const EMPTY_DOC: LiteraryDoc = { type: "doc", content: [] };

export type DocParseResult =
  | { ok: true; doc: LiteraryDoc }
  | { ok: false; error: "too_large" | "invalid_json" | "invalid_document"; issues: string[] };

/**
 * Validates an untrusted document (a JSON string or an already-parsed value). Returns the
 * document with every string NFC-normalised, or the reasons it was rejected.
 */
export function parseLiteraryDoc(input: unknown): DocParseResult {
  let value = input;
  if (typeof input === "string") {
    if (input.length > LIMITS.docChars) return { ok: false, error: "too_large", issues: [] };
    try {
      value = JSON.parse(input);
    } catch {
      return { ok: false, error: "invalid_json", issues: [] };
    }
  } else if (JSON.stringify(input ?? null).length > LIMITS.docChars) {
    return { ok: false, error: "too_large", issues: [] };
  }
  const result = literaryDocSchema.safeParse(value);
  if (result.success) return { ok: true, doc: result.data };
  return {
    ok: false,
    error: "invalid_document",
    issues: result.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join(".") || "doc"}: ${issue.message}`),
  };
}

/* ── Plain text (word count, reading time, search and export) ─────────────────────────── */

function inlineText(content: LiteraryInline[] | undefined): string {
  return (content ?? [])
    .map((node) => (node.type === "text" ? node.text : node.type === "hardBreak" ? "\n" : ""))
    .join("");
}

function blockText(node: LiteraryBlock): string {
  switch (node.type) {
    case "paragraph":
    case "heading":
    case "pullQuote":
      return inlineText(node.content);
    case "verse":
      return (node.content ?? []).map((text) => text.text).join("");
    case "epigraph":
      return node.content.map(blockText).join("\n\n");
    case "dedication":
      return node.content.map(blockText).join("\n\n");
    case "sectionBreak":
      return "";
    case "figure":
      return inlineText(node.content); // the caption (alt text describes the image instead)
  }
}

/**
 * The document's text, blocks separated by a blank line. Verse is returned exactly as
 * written. Footnotes are excluded (they are not part of the body text) and section breaks
 * produce nothing.
 */
export function docToPlainText(doc: LiteraryDoc, options: { captions?: boolean } = {}): string {
  const captions = options.captions ?? true;
  return (doc.content ?? [])
    .filter((node) => captions || node.type !== "figure")
    .map(blockText)
    .filter((text) => text.length > 0)
    .join("\n\n");
}

/** Footnote texts in document order (export, Phase 3 M4). */
export function docFootnotes(doc: LiteraryDoc): string[] {
  const notes: string[] = [];
  const visit = (content: LiteraryInline[] | undefined) => {
    for (const node of content ?? []) if (node.type === "footnote") notes.push(node.attrs.note);
  };
  const walk = (node: LiteraryBlock) => {
    if (node.type === "paragraph" || node.type === "heading" || node.type === "pullQuote") {
      visit(node.content);
    } else if (node.type === "epigraph" || node.type === "dedication") {
      node.content.forEach(walk);
    }
  };
  (doc.content ?? []).forEach(walk);
  return notes;
}

/**
 * JSON with object keys sorted, so two documents can be compared regardless of key order
 * (Postgres jsonb reorders keys; the editor does not). Array order and all text are kept.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(
          Object.entries(inner as Record<string, unknown>).sort(([a], [b]) =>
            a < b ? -1 : a > b ? 1 : 0,
          ),
        )
      : inner,
  );
}

/** Figures in document order (FR-07: reading time, export, the media references). */
export function docFigures(
  doc: LiteraryDoc,
): { mediaId: string; alt: string; decorative: boolean }[] {
  return (doc.content ?? []).flatMap((node) => (node.type === "figure" ? [node.attrs] : []));
}
