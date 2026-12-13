"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { cacheTags } from "@/lib/cache-tags";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { explainTranslationError } from "./errors";

/*
 * FR-19 translation links (owner decisions T1, T2, 2026-12-13). The database decides every
 * rule (migration 16: aal2 administrator, no self or duplicate link, one original per group,
 * one work per language, no new link to a work in Trash) and audits the change; these actions
 * validate the form, call it, and expire the public pages of every work in the group.
 */

export type TranslationState = { error?: string; done?: string };

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const SESSION_EXPIRED = "Your session has ended. Sign in again.";

async function isAdmin(): Promise<boolean> {
  try {
    await requireAdmin();
    return true;
  } catch (error) {
    if (error instanceof AuthorizationError) return false;
    throw error;
  }
}

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

/** Expires the reading pages of these works (their partner links change) and the catalogue. */
async function expire(supabase: Supabase, ids: string[]) {
  updateTag(cacheTags.catalogue);
  const { data } = await supabase.from("works").select("id, slug").in("id", ids);
  for (const work of data ?? []) {
    updateTag(cacheTags.work(work.id));
    updateTag(cacheTags.workSlug(work.slug));
  }
}

/** The works sharing a group with this one (before or after a change), this one included. */
async function groupOf(supabase: Supabase, workId: string): Promise<string[]> {
  const { data: self } = await supabase
    .from("works")
    .select("translation_group")
    .eq("id", workId)
    .maybeSingle();
  if (!self?.translation_group) return [workId];
  const { data } = await supabase
    .from("works")
    .select("id")
    .eq("translation_group", self.translation_group);
  return [...new Set([workId, ...(data ?? []).map((row) => row.id)])];
}

const linkInput = z.object({
  workId: z.uuid(),
  partnerId: z.uuid({ message: "Choose a work." }),
  role: z.enum(["original", "translation"], { message: "Choose which work is the original." }),
});

/** Links this work and the chosen one; `role` says what THIS work is. */
export async function linkTranslation(
  _: TranslationState,
  formData: FormData,
): Promise<TranslationState> {
  if (!(await isAdmin())) return { error: SESSION_EXPIRED };
  const input = linkInput.safeParse({
    workId: field(formData, "workId"),
    partnerId: field(formData, "partnerId"),
    role: field(formData, "role"),
  });
  if (!input.success)
    return { error: input.error.issues[0]?.message ?? "The form could not be read." };
  const { workId, partnerId, role } = input.data;
  const original = role === "original" ? workId : partnerId;
  const translation = role === "original" ? partnerId : workId;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("link_translation", {
    p_original: original,
    p_translation: translation,
  });
  if (error) return { error: explainTranslationError(error.code, error.message) };
  await expire(supabase, await groupOf(supabase, workId));
  refresh();
  return { done: "Linked." };
}

/** Removes this work's link (a translation, or an unlinked original's last translation). */
export async function unlinkTranslation(
  _: TranslationState,
  formData: FormData,
): Promise<TranslationState> {
  if (!(await isAdmin())) return { error: SESSION_EXPIRED };
  const input = z.object({ workId: z.uuid() }).safeParse({ workId: field(formData, "workId") });
  if (!input.success) return { error: "The form could not be read." };

  const supabase = await createSupabaseServerClient();
  const before = await groupOf(supabase, input.data.workId);
  const { error } = await supabase.rpc("unlink_translation", { p_work: input.data.workId });
  if (error) return { error: explainTranslationError(error.code, error.message) };
  await expire(supabase, before);
  refresh();
  return { done: "Link removed." };
}
