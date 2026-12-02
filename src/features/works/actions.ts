"use server";

import { redirect } from "next/navigation";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { createWorkSchema, parseDraftInput } from "./schema";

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
  const { data: work, error } = await supabase
    .from("works")
    .insert({ kind, lang, slug })
    .select("id")
    .single();
  if (error || !work) {
    if (error?.code === "23505") {
      return { fieldErrors: { slug: "Another work already uses this web address." } };
    }
    return { error: "The work could not be created. Try again." };
  }

  const { error: draftError } = await supabase
    .from("work_drafts")
    .insert({ work_id: work.id, title });
  if (draftError) {
    // Keep the two rows together: remove the work if its draft could not be created.
    await supabase.from("works").delete().eq("id", work.id);
    return { error: "The work could not be created. Try again." };
  }

  redirect(`/admin/works/${work.id}`);
}

export type SaveDraftResult = { ok: true; savedAt: string } | { ok: false; error: string };

/** Saves the title and document of a draft. Nothing public changes until publishing (M4). */
export async function saveDraft(input: unknown): Promise<SaveDraftResult> {
  if (!(await adminOrNull())) return { ok: false, error: SESSION_EXPIRED };

  const draft = parseDraftInput(input);
  if (!draft.ok) return draft;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_drafts")
    .update({ title: draft.title, doc: draft.doc as unknown as NonNullable<Json> })
    .eq("work_id", draft.workId)
    .select("updated_at")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "The draft could not be saved. Try again." };
  return { ok: true, savedAt: data.updated_at };
}
