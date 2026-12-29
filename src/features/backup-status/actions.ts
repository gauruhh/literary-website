"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { SESSION_EXPIRED, studioClient } from "@/lib/auth/studio";

/*
 * The author's own backup copies (owner, 2026-12-30, decision 5). Only what is written down
 * changes here: no backup is made, opened or deleted by the site.
 */
export type BackupActionState = { error?: string; done?: string };

export async function noteCopy(
  _previous: BackupActionState,
  form: FormData,
): Promise<BackupActionState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const input = z
    .object({ made: z.iso.date(), checked: z.literal("yes") })
    .safeParse(Object.fromEntries(form));
  if (!input.success) {
    return { error: "Choose the day of the backup and confirm that you have checked it." };
  }
  const { error } = await supabase.rpc("note_copy", { p_made_at: `${input.data.made}T00:00:00Z` });
  if (error) {
    return {
      error:
        error.code === "22023"
          ? "A backup cannot be from the future."
          : "It was not recorded. Try again.",
    };
  }
  refresh();
  return { done: "Recorded." };
}

export async function copyGone(
  _previous: BackupActionState,
  form: FormData,
): Promise<BackupActionState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "The request could not be read." };
  const { error } = await supabase.rpc("copy_gone", { p_id: id.data });
  if (error) {
    return {
      error:
        error.code === "PT409"
          ? "This is your newest working copy: it stays until a newer one has been checked."
          : "It was not recorded. Load the page again.",
    };
  }
  refresh();
  return {};
}
