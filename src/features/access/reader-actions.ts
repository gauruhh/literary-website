"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { slugSchema } from "@/features/works/schema";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * A reader enters a protected work's key (Phase 5 C7). The key goes to the database once, as a
 * bound parameter of redeem_work_key(), which applies the per-account limits, compares it with
 * the stored bcrypt hash and records the grant. The key is never logged, stored in the form
 * state, put in a URL or sent back. Every failure looks the same to the reader.
 */
export type KeyFormState = {
  message?:
    "invalid" | "tooMany" | "unavailable" | "failed" | "confirmEmail" | "suspended" | "terms";
};

const input = z.object({
  locale: z.enum(["ne", "en"]),
  workId: z.uuid(),
  slug: slugSchema,
  /** The chapter the reader was on the way to; the work itself when absent. */
  chapter: slugSchema.optional(),
  // Bounded only to cap the request; the database refuses anything over 72 bytes.
  key: z.string().min(1).max(300),
});

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

export async function redeemKey(_: KeyFormState, formData: FormData): Promise<KeyFormState> {
  const parsed = input.safeParse({
    locale: text(formData, "locale"),
    workId: text(formData, "workId"),
    slug: text(formData, "slug"),
    chapter: text(formData, "chapter") || undefined,
    key: text(formData, "key"),
  });
  if (!parsed.success) return { message: "invalid" };
  if (!hasSupabaseEnv()) return { message: "failed" };
  const { locale, workId, slug, chapter, key } = parsed.data;
  const readingPath = `/${locale}/account/read/${slug}${chapter ? `/${chapter}` : ""}`;

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const viewer = data ? viewerFromClaims(data.claims) : null;
  if (!viewer || viewer.isAdmin) {
    redirect(`/${locale}/account/sign-in?next=${encodeURIComponent(readingPath)}`);
  }

  const { data: result, error } = await supabase.rpc("redeem_work_key", {
    p_work_id: workId,
    p_key: key,
  });
  if (error) {
    if (error.code === "PT429") return { message: "tooMany" };
    if (error.code === "42501") return { message: "confirmEmail" };
    if (error.code === "PT403") return { message: "suspended" };
    if (error.code === "PT428" || error.code === "PT412") return { message: "terms" };
    return { message: "failed" };
  }
  // Straight to the work or chapter, which says once that the key worked. Never the key itself.
  if (result === "granted") {
    // What this reader may open has just changed: the browser's router must forget the answers it
    // remembers from before (a locked chapter's redirect here would otherwise be followed again).
    refresh();
    redirect(`${readingPath}?unlocked=1`);
  }
  if (result === "unavailable") return { message: "unavailable" };
  return { message: "invalid" };
}
