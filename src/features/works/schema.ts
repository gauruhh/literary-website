import { z } from "zod";
import { parseLiteraryDoc, type LiteraryDoc } from "@/lib/content/doc/model";

/** Forms written in the single-document editor (M2). Chapters (M4), manga (M5) and PDF (M5) follow. */
export const EDITABLE_KINDS = ["poem", "story", "essay"] as const;
export const ALL_KINDS = ["poem", "story", "essay", "manga", "illustrated", "pdf"] as const;
export const LANGS = ["ne", "en", "mixed"] as const;

export type WorkKind = (typeof ALL_KINDS)[number];
export type WorkLang = (typeof LANGS)[number];

export const KIND_LABELS: Record<WorkKind, string> = {
  poem: "Poem",
  story: "Story",
  essay: "Essay / writing",
  manga: "Manga",
  illustrated: "Illustrated story",
  pdf: "PDF",
};

export const LANG_LABELS: Record<WorkLang, string> = {
  ne: "Nepali",
  en: "English",
  mixed: "Nepali and English",
};

const CONTROL = /[\u0000-\u001F\u007F]/;

/** A title as written (NFC only; never trimmed inside, leading/trailing spaces refused). */
export const titleSchema = z
  .string()
  .transform((value) => value.normalize("NFC"))
  .pipe(
    z
      .string()
      .min(1, "Enter a title.")
      .max(300, "Titles can be up to 300 characters.")
      .refine((value) => value === value.trim(), "Remove spaces at the start or end of the title.")
      .refine((value) => !CONTROL.test(value), "The title contains invalid characters."),
  );

/** Matches private.is_slug in the database. */
export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z
      .string()
      .max(120, "Web addresses can be up to 120 characters.")
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        "Use lowercase Latin letters, digits and single hyphens (for example: first-rain).",
      ),
  );

export const createWorkSchema = z.object({
  kind: z.enum(EDITABLE_KINDS, "Choose a form."),
  lang: z.enum(LANGS, "Choose a language."),
  title: titleSchema,
  slug: slugSchema,
});

export const saveDraftSchema = z.object({
  workId: z.uuid(),
  title: titleSchema,
  doc: z.string(),
});

export type SaveDraftInput = z.input<typeof saveDraftSchema>;

export type ParsedDraft =
  { ok: true; workId: string; title: string; doc: LiteraryDoc } | { ok: false; error: string };

/**
 * Everything the save action accepts, checked in one place (ST-12): the work id, the title,
 * and the document against the literary allow-list.
 */
export function parseDraftInput(input: unknown): ParsedDraft {
  const fields = saveDraftSchema.safeParse(input);
  if (!fields.success) {
    const titleIssue = fields.error.issues.find((issue) => issue.path[0] === "title");
    return { ok: false, error: titleIssue?.message ?? "The draft could not be read." };
  }
  const doc = parseLiteraryDoc(fields.data.doc);
  if (!doc.ok) {
    return {
      ok: false,
      error:
        doc.error === "too_large"
          ? "This text is too long for one document. Split it into chapters."
          : "The text contains content the editor does not allow, so it was not saved.",
    };
  }
  return { ok: true, workId: fields.data.workId, title: fields.data.title, doc: doc.doc };
}
