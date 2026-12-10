"use server";

import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { themeSchema } from "./profile-schema";

/**
 * FR-18: while a reader is signed in, the header's theme switch also saves the choice to their
 * account (their own row, RLS). Visitors and administrators: nothing is saved. Never throws:
 * the switch has already applied the theme in this browser.
 */
export async function saveThemePreference(theme: unknown): Promise<void> {
  const input = themeSchema.safeParse(theme);
  if (!input.success || !hasSupabaseEnv()) return;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const viewer = data ? viewerFromClaims(data.claims) : null;
  if (!viewer || viewer.isAdmin) return;
  await supabase
    .from("profile_settings")
    .update({ preferred_theme: input.data })
    .eq("user_id", viewer.userId);
}
