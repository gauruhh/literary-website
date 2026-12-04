import { z } from "zod";
import { parseLiteraryDoc, type LiteraryDoc } from "@/lib/content/doc/model";

/** Forms written in the editor (M2). Stories and essays can also have chapters (M4); manga and PDF follow (M5). */
export const EDITABLE_KINDS = ["poem", "story", "essay"] as const;
/** Forms that can be created: the editor's, plus manga and illustrated works (M5 checkpoint 3), whose chapters hold imported pages. */
export const CREATABLE_KINDS = [...EDITABLE_KINDS, "manga", "illustrated"] as const;
/** Forms that can have chapters (owner decision, M4; M5 adds manga; the database enforces it too). */
export const CHAPTERED_KINDS = ["story", "essay", "manga", "illustrated"] as const;
/** Chapters made of pages rather than text. */
export const PAGED_KINDS = ["manga", "illustrated"] as const;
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
  kind: z.enum(CREATABLE_KINDS, "Choose a form."),
  lang: z.enum(LANGS, "Choose a language."),
  title: titleSchema,
  slug: slugSchema,
});

export const SAVE_MODES = ["autosave", "manual", "overwrite"] as const;

const versionSchema = z.number().int().min(1).max(2_147_483_647);

/** A chapter's draft when `sectionId` is given (M4), else the work's own draft. */
const sectionId = z.uuid().optional();

export const saveDraftSchema = z.object({
  workId: z.uuid(),
  sectionId,
  title: titleSchema,
  doc: z.string(),
  expectedVersion: versionSchema,
  mode: z.enum(SAVE_MODES),
});

export type SaveDraftInput = z.input<typeof saveDraftSchema>;

/** Keeping the author's unsaved text as a revision (they chose the saved version instead). */
export const keepCopySchema = z.object({
  workId: z.uuid(),
  sectionId,
  title: titleSchema,
  doc: z.string(),
});

export const restoreRevisionSchema = z.object({
  workId: z.uuid(),
  sectionId,
  revisionId: z.uuid(),
  expectedVersion: versionSchema,
});

export const revisionRefSchema = z.object({ workId: z.uuid(), sectionId, revisionId: z.uuid() });

export const REVISION_REASON_LABELS: Record<string, string> = {
  autosave: "Autosave checkpoint",
  manual: "Saved",
  publish: "Published",
  restore: "Restored",
  before_restore: "Before restoring an earlier version",
  replaced: "Replaced by another window's text",
  unsaved_copy: "Unsaved text from another window",
};

export type ParsedDraft =
  | {
      ok: true;
      workId: string;
      sectionId?: string;
      title: string;
      doc: LiteraryDoc;
      expectedVersion: number;
      mode: (typeof SAVE_MODES)[number];
    }
  | { ok: false; error: string };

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
  return { ...fields.data, ok: true, doc: doc.doc };
}

/** Title and document only (keeping a copy): the same checks as a save. */
export function parseCopyInput(
  input: unknown,
):
  | { ok: true; workId: string; sectionId?: string; title: string; doc: LiteraryDoc }
  | { ok: false; error: string } {
  const fields = keepCopySchema.safeParse(input);
  if (!fields.success) return { ok: false, error: "The text could not be read." };
  const doc = parseLiteraryDoc(fields.data.doc);
  if (!doc.ok) return { ok: false, error: "The text contains content the editor does not allow." };
  return {
    ok: true,
    workId: fields.data.workId,
    sectionId: fields.data.sectionId,
    title: fields.data.title,
    doc: doc.doc,
  };
}
