"use server";

import { redirect } from "next/navigation";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { z } from "zod";
import { docToPlainText, parseLiteraryDoc, type LiteraryDoc } from "@/lib/content/doc/model";
import { countWords } from "@/lib/content/reading-time";
import {
  createWorkSchema,
  parseCopyInput,
  parseDraftInput,
  restoreRevisionSchema,
  revisionRefSchema,
} from "./schema";

/*
 * Admin writes for works and drafts (Phase 3 M2). Each action re-checks the administrator
 * (claims at aal2 + the database role) and validates its input; RLS checks again on write.
 * Errors are plain sentences; database and stack details never reach the browser.
 */

const SESSION_EXPIRED = "Your session has ended. Sign in again; your text is still in this window.";

async function adminOrNull() {
  try {
    return await requireAdmin();
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
}

/** True when the chapter belongs to the work (both ids come from the browser). */
async function chapterBelongsTo(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  sectionId: string,
  workId: string,
) {
  const { data } = await supabase
    .from("work_sections")
    .select("id")
    .eq("id", sectionId)
    .eq("work_id", workId)
    .maybeSingle();
  return Boolean(data);
}

export type CreateWorkState = {
  error?: string;
  fieldErrors?: Partial<Record<"kind" | "lang" | "title" | "slug", string>>;
};

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

export async function createWork(
  _previous: CreateWorkState,
  formData: FormData,
): Promise<CreateWorkState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };

  const input = createWorkSchema.safeParse({
    kind: text(formData, "kind"),
    lang: text(formData, "lang"),
    title: text(formData, "title"),
    slug: text(formData, "slug"),
  });
  if (!input.success) {
    const fieldErrors: CreateWorkState["fieldErrors"] = {};
    for (const issue of input.error.issues) {
      const key = issue.path[0];
      if (key === "kind" || key === "lang" || key === "title" || key === "slug") {
        fieldErrors[key] ??= issue.message;
      }
    }
    return { fieldErrors };
  }

  const supabase = await createSupabaseServerClient();
  const { kind, lang, title, slug } = input.data;
  // One transaction (migration 9): the work and its draft are created together or not at all.
  const { data: workId, error } = await supabase.rpc("create_work", {
    p_kind: kind,
    p_lang: lang,
    p_slug: slug,
    p_title: title,
  });
  if (error || !workId) {
    if (error?.code === "23505") {
      return { fieldErrors: { slug: "Another work already uses this web address." } };
    }
    return { error: "The work could not be created. Try again." };
  }

  redirect(`/admin/works/${workId}`);
}

export type SaveDraftResult =
  | { kind: "saved"; version: number; savedAt: string }
  | { kind: "conflict"; version: number; savedAt: string }
  | { kind: "error"; message: string; retry: boolean };

const SAVE_FAILED = "The draft could not be saved.";

/**
 * Saves the title and document of a draft with an optimistic-concurrency check (the version
 * the editor last saw). Nothing public changes until publishing (M4).
 */
export async function saveDraft(input: unknown): Promise<SaveDraftResult> {
  if (!(await adminOrNull())) return { kind: "error", message: SESSION_EXPIRED, retry: false };

  const draft = parseDraftInput(input);
  if (!draft.ok) return { kind: "error", message: draft.error, retry: false };

  const supabase = await createSupabaseServerClient();
  const common = {
    p_expected_version: draft.expectedVersion,
    p_title: draft.title,
    p_doc: draft.doc as unknown as Json,
    p_mode: draft.mode,
  };
  const { data, error } = await (draft.sectionId
    ? supabase.rpc("save_section_draft", { p_section_id: draft.sectionId, ...common }).single()
    : supabase.rpc("save_work_draft", { p_work_id: draft.workId, ...common }).single());
  if (error || !data) {
    // P0002: the work is gone; 42501: the session lost its rights. Retrying can't help.
    const permanent = error?.code === "P0002" || error?.code === "42501";
    return {
      kind: "error",
      message: error?.code === "42501" ? SESSION_EXPIRED : SAVE_FAILED,
      retry: !permanent,
    };
  }
  return data.outcome === "conflict"
    ? { kind: "conflict", version: data.new_version, savedAt: data.saved_at }
    : { kind: "saved", version: data.new_version, savedAt: data.saved_at };
}

export type DraftSnapshot = { title: string; doc: LiteraryDoc; version: number; savedAt: string };

/** The stored draft (after a conflict, to show or take the saved version). */
export async function loadDraft(
  workId: unknown,
  sectionId?: unknown,
): Promise<DraftSnapshot | { error: string }> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(workId);
  const section = z
    .uuid()
    .optional()
    .safeParse(sectionId ?? undefined);
  if (!id.success || !section.success) return { error: "The draft could not be loaded." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await (section.data
    ? supabase
        .from("work_section_drafts")
        .select("title, doc, version, updated_at, work_sections!inner(work_id)")
        .eq("section_id", section.data)
        .eq("work_sections.work_id", id.data)
        .maybeSingle()
    : supabase
        .from("work_drafts")
        .select("title, doc, version, updated_at")
        .eq("work_id", id.data)
        .maybeSingle());
  if (error || !data) return { error: "The draft could not be loaded." };
  const doc = parseLiteraryDoc(data.doc);
  if (!doc.ok) return { error: "The stored draft did not pass validation." };
  return { title: data.title, doc: doc.doc, version: data.version, savedAt: data.updated_at };
}

/** Keeps the author's unsaved text as a revision before they take the saved version. */
export async function keepUnsavedCopy(input: unknown): Promise<{ ok: true } | { error: string }> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const copy = parseCopyInput(input);
  if (!copy.ok) return { error: copy.error };
  const supabase = await createSupabaseServerClient();
  if (copy.sectionId && !(await chapterBelongsTo(supabase, copy.sectionId, copy.workId))) {
    return { error: "Your text could not be kept, so nothing was changed." };
  }
  // keep_unsaved_copy fixes the reason and checks the chapter's work (M6: revisions are not
  // directly writable).
  const { error } = await supabase.rpc("keep_unsaved_copy", {
    p_work_id: copy.workId,
    p_section_id: (copy.sectionId ?? null) as string,
    p_title: copy.title,
    p_doc: copy.doc as unknown as NonNullable<Json>,
  });
  return error ? { error: "Your text could not be kept, so nothing was changed." } : { ok: true };
}

export type RevisionSummary = {
  id: string;
  reason: string;
  createdAt: string;
  title: string | null;
  words: number;
};

export async function listRevisions(
  workId: unknown,
  sectionId?: unknown,
): Promise<RevisionSummary[] | { error: string }> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(workId);
  const section = z
    .uuid()
    .optional()
    .safeParse(sectionId ?? undefined);
  if (!id.success || !section.success) return { error: "The history could not be loaded." };
  const supabase = await createSupabaseServerClient();
  const revisions = supabase
    .from("work_revisions")
    .select("id, reason, created_at, title, doc")
    .eq("work_id", id.data);
  const [{ data: work }, { data, error }] = await Promise.all([
    supabase.from("works").select("lang").eq("id", id.data).maybeSingle(),
    (section.data ? revisions.eq("section_id", section.data) : revisions.is("section_id", null))
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(100),
  ]);
  if (error || !data) return { error: "The history could not be loaded." };
  const lang = work?.lang === "en" ? "en" : "ne";
  return data.map((row) => {
    const doc = parseLiteraryDoc(row.doc);
    return {
      id: row.id,
      reason: row.reason,
      createdAt: row.created_at,
      title: row.title,
      words: doc.ok ? countWords(docToPlainText(doc.doc), lang) : 0,
    };
  });
}

export type RevisionPreview = { title: string | null; text: string; createdAt: string };

export async function previewRevision(
  input: unknown,
): Promise<RevisionPreview | { error: string }> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const ref = revisionRefSchema.safeParse(input);
  if (!ref.success) return { error: "The version could not be loaded." };
  const supabase = await createSupabaseServerClient();
  const query = supabase
    .from("work_revisions")
    .select("title, doc, created_at")
    .eq("id", ref.data.revisionId)
    .eq("work_id", ref.data.workId);
  const { data, error } = await (
    ref.data.sectionId ? query.eq("section_id", ref.data.sectionId) : query.is("section_id", null)
  ).maybeSingle();
  if (error || !data) return { error: "The version could not be loaded." };
  const doc = parseLiteraryDoc(data.doc);
  if (!doc.ok) return { error: "This version did not pass validation." };
  return { title: data.title, text: docToPlainText(doc.doc), createdAt: data.created_at };
}

export type RestoreResult =
  | ({ kind: "restored" } & DraftSnapshot)
  | { kind: "conflict" }
  | { kind: "error"; message: string };

/** Restores a revision; the current draft is kept in the history first (by the database). */
export async function restoreRevision(input: unknown): Promise<RestoreResult> {
  if (!(await adminOrNull())) return { kind: "error", message: SESSION_EXPIRED };
  const ref = restoreRevisionSchema.safeParse(input);
  if (!ref.success) return { kind: "error", message: "The version could not be restored." };
  const supabase = await createSupabaseServerClient();
  if (
    ref.data.sectionId &&
    !(await chapterBelongsTo(supabase, ref.data.sectionId, ref.data.workId))
  ) {
    return { kind: "error", message: "The version could not be restored." };
  }
  const { data, error } = await (ref.data.sectionId
    ? supabase
        .rpc("restore_section_revision", {
          p_section_id: ref.data.sectionId,
          p_revision_id: ref.data.revisionId,
          p_expected_version: ref.data.expectedVersion,
        })
        .single()
    : supabase
        .rpc("restore_work_revision", {
          p_work_id: ref.data.workId,
          p_revision_id: ref.data.revisionId,
          p_expected_version: ref.data.expectedVersion,
        })
        .single());
  if (error || !data) return { kind: "error", message: "The version could not be restored." };
  if (data.outcome === "conflict") return { kind: "conflict" };
  const draft = await loadDraft(ref.data.workId, ref.data.sectionId);
  if ("error" in draft) return { kind: "error", message: draft.error };
  return { kind: "restored", ...draft };
}
