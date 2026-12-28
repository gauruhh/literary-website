"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  /** One notice, or none for all of them. */
  id: z.uuid().optional(),
  read: z.enum(["1", "0"]).catch("1"),
  locale: z.enum(["ne", "en"]).catch("ne"),
});
export type MarkState = { problem?: boolean };

/** Marks one of the reader's notices as read or unread, or all of them as read. */
export async function markNotifications(_previous: MarkState, form: FormData): Promise<MarkState> {
  const input = schema.safeParse(Object.fromEntries(form));
  if (!input.success || !hasSupabaseEnv()) return { problem: true };
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims || !viewerFromClaims(claims.claims)) {
    redirect(
      `/${input.data.locale}/account/sign-in?next=/${input.data.locale}/account/notifications`,
    );
  }
  const { id, read } = input.data;
  const { error } = await supabase.rpc("mark_notifications", {
    ...(id ? { p_ids: [id] } : {}),
    p_read: id === undefined || read === "1",
  });
  if (error) return { problem: true };
  refresh();
  return {};
}
