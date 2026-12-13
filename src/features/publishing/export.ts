import type { LiteraryBlock, LiteraryDoc, LiteraryInline } from "@/lib/content/doc/model";
import { createZip, type ZipEntry } from "@/lib/zip";

/*
 * Export of one work (Phase 3 M4) as a ZIP archive. The JSON files are the original documents
 * exactly as stored (the complete, lossless copy: every character, space, line break, mark,
 * link and note). The .txt files are a readable copy: verse byte-for-byte, footnotes as [n]
 * with the notes at the end. Nothing is reformatted, translated or "corrected".
 */

export type ExportText = {
  title: string | null;
  /** The validated document, for the readable copy (null if the stored one is invalid). */
  doc: LiteraryDoc | null;
  /** The document exactly as stored, written to the JSON file (defaults to `doc`). */
  stored?: unknown;
};

export type ExportChapter = {
  slug: string;
  position: number;
  status: string;
  inTrash: boolean;
  publishedAt: string | null;
  draft: ExportText;
  published: ExportText | null;
  /** A manga or illustrated chapter's page documents, exactly as stored (M5). */
  manga?: { draft: unknown; published: unknown };
};

/**
 * A media file of the work (M5): its originals (byte-for-byte), the page and style files of
 * imported manga, and shared images used as covers. Each is listed with its SHA-256; the
 * files themselves are added to the archive by the browser ("Export with media files"),
 * which checks every one against this SHA-256 before writing the archive.
 */
export type ExportMedia = {
  id: string;
  role: string;
  kind: string;
  mime: string;
  filename: string | null;
  bytes: number;
  sha256: string;
  /** Path inside the archive. */
  path: string;
};

export type ExportInput = {
  work: {
    id: string;
    slug: string;
    kind: string;
    lang: string;
    status: string;
    publishedAt: string | null;
    draftVersion: number;
    publishedVersion: number | null;
  };
  draft: ExportText;
  published: ExportText | null;
  chapters: ExportChapter[];
  exportedAt: Date;
  media?: ExportMedia[];
  /** Whether the media files themselves are in this archive (only when the browser adds them). */
  mediaIncluded?: boolean;
  /**
   * FR-19: the works linked with this one as translations (ids, addresses, languages and
   * roles only; never their text, which is exported with each work).
   */
  translations?: { id: string; slug: string; lang: string; role: "original" | "translation" }[];
};

export const EXPORT_FORMAT = "literary-website-export/1";

/* ── Readable text ──────────────────────────────────────────────────────────────────────── */

function inlineText(content: LiteraryInline[] | undefined, notes: string[]): string {
  return (content ?? [])
    .map((node) => {
      if (node.type === "text") return node.text;
      if (node.type === "hardBreak") return "\n";
      notes.push(node.attrs.note);
      return `[${notes.length}]`;
    })
    .join("");
}

function blockText(node: LiteraryBlock, notes: string[]): string {
  switch (node.type) {
    case "paragraph":
    case "heading":
    case "pullQuote":
      return inlineText(node.content, notes);
    case "verse":
      // Exactly as written: no trimming, no joining of lines.
      return (node.content ?? []).map((text) => text.text).join("");
    case "epigraph":
    case "dedication":
      return node.content.map((inner) => blockText(inner, notes)).join("\n\n");
    case "sectionBreak":
      return "* * *";
    case "figure": {
      // FR-07: the image is named by its alternative text; the file itself is in the media
      // export, named by its id in manifest.json.
      const label = node.attrs.decorative ? "[Image: decorative]" : `[Image: ${node.attrs.alt}]`;
      const caption = inlineText(node.content, notes);
      return caption ? `${label}\n${caption}` : label;
    }
  }
}

/** Title, blank line, blocks separated by blank lines, then the notes (if any). */
export function exportPlainText(text: ExportText): string {
  if (!text.doc && text.stored != null) {
    return `${text.title ?? ""}\n\n(This document did not pass validation; the JSON file next to this one holds it exactly as stored.)\n`;
  }
  const notes: string[] = [];
  const body = (text.doc?.content ?? []).map((block) => blockText(block, notes)).join("\n\n");
  const parts = [text.title ?? "", body];
  if (notes.length > 0) {
    parts.push(["Notes", ...notes.map((note, index) => `[${index + 1}] ${note}`)].join("\n"));
  }
  return `${parts.join("\n\n")}\n`;
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const textJson = (text: ExportText) =>
  json({ title: text.title, doc: text.stored !== undefined ? text.stored : text.doc });

/** File-name-safe chapter folder: position and the (already safe) slug. */
const chapterFolder = (chapter: ExportChapter) =>
  `chapters/${String(chapter.position).padStart(3, "0")}-${chapter.slug}`;

function readme(input: ExportInput, files: string[]): string {
  const { work } = input;
  return [
    "Export of one work",
    "==================",
    "",
    `Web address (slug): ${work.slug}`,
    `Form: ${work.kind}`,
    `Language: ${work.lang}`,
    `Status: ${work.status}${work.publishedAt ? ` (first published ${work.publishedAt})` : ""}`,
    `Draft version: ${work.draftVersion}`,
    `Published version: ${work.publishedVersion ?? "none"}`,
    `Chapters: ${input.chapters.length}`,
    `Exported: ${input.exportedAt.toISOString()}`,
    `Format: ${EXPORT_FORMAT}`,
    "",
    "Files",
    "-----",
    "*.json  The original document exactly as stored: the complete copy, with every",
    "        character, space, line break, emphasis, link and note (UTF-8, NFC).",
    "*.txt   A readable copy (UTF-8). Verse is byte-for-byte; footnotes appear as [n]",
    "        with the notes at the end; a section break is written as * * *.",
    "draft/      The current draft (what the editor shows).",
    "published/  The text readers see (only when it has been published).",
    "chapters/   One folder per chapter, in reading order, with its draft and published text.",
    "            Manga chapters: draft-pages.json and published-pages.json (the page lists).",
    ...(input.media?.length
      ? [
          input.mediaIncluded
            ? "media/      The work's original files byte-for-byte, imported manga page and style"
            : 'media/      NOT in this archive: use "Export with media files" in the admin to',
          input.mediaIncluded
            ? "            files, and shared images used as covers or figures; each checked against its SHA-256."
            : "            include the originals (listed with their SHA-256 in manifest.json).",
        ]
      : []),
    "manifest.json  Details of the work and of every file.",
    "",
    ...files.map((file) => `- ${file}`),
    "",
  ].join("\n");
}

export function buildExportEntries(input: ExportInput): ZipEntry[] {
  const entries: ZipEntry[] = [];
  const add = (name: string, data: string) => entries.push({ name, data });

  add("draft/work.json", textJson(input.draft));
  add("draft/work.txt", exportPlainText(input.draft));
  if (input.published) {
    add("published/work.json", textJson(input.published));
    add("published/work.txt", exportPlainText(input.published));
  }
  for (const chapter of input.chapters) {
    const folder = chapterFolder(chapter);
    add(`${folder}/draft.json`, textJson(chapter.draft));
    add(`${folder}/draft.txt`, exportPlainText(chapter.draft));
    if (chapter.published) {
      add(`${folder}/published.json`, textJson(chapter.published));
      add(`${folder}/published.txt`, exportPlainText(chapter.published));
    }
    if (chapter.manga) {
      add(`${folder}/draft-pages.json`, json(chapter.manga.draft));
      if (chapter.manga.published != null) {
        add(`${folder}/published-pages.json`, json(chapter.manga.published));
      }
    }
  }

  const files = entries.map((entry) => entry.name);
  const manifest = {
    format: EXPORT_FORMAT,
    exportedAt: input.exportedAt.toISOString(),
    work: input.work,
    chapters: input.chapters.map((chapter) => ({
      slug: chapter.slug,
      position: chapter.position,
      status: chapter.status,
      inTrash: chapter.inTrash,
      publishedAt: chapter.publishedAt,
      folder: chapterFolder(chapter),
    })),
    files,
    ...(input.translations?.length ? { translations: input.translations } : {}),
    ...(input.media?.length
      ? { mediaIncluded: Boolean(input.mediaIncluded), media: input.media }
      : {}),
  };
  return [
    {
      name: "README.txt",
      data: readme(input, [
        ...files,
        ...(input.mediaIncluded ? (input.media ?? []).map((m) => m.path) : []),
        "manifest.json",
      ]),
    },
    { name: "manifest.json", data: json(manifest) },
    ...entries,
  ];
}

export function buildExportZip(input: ExportInput): Uint8Array {
  return createZip(buildExportEntries(input), input.exportedAt);
}
