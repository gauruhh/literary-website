"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  version: z.string().regex(/^[1-9]\d{0,2}\.\d{1,3}$/),
  locale: z.enum(["ne", "en"]),
});
export type TermsState = { ok?: boolean; problem?: "changed" | "failed" };

/**
 * The reader accepts the version of the Terms they were shown. The database records account,
 * version and time, nothing else, and refuses any version but the one in force. This has nothing
 * to do with the cookie choice, which stays as it is.
 */
export async function acceptTerms(_previous: TermsState, form: FormData): Promise<TermsState> {
  const input = schema.safeParse({ version: form.get("version"), locale: form.get("locale") });
  if (!input.success || !hasSupabaseEnv()) return { problem: "failed" };
  const viewer = await getViewer();
  if (!viewer || viewer.isAdmin) redirect(`/${input.data.locale}/account/sign-in`);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("accept_terms", { p_version: input.data.version });
  if (error) return { problem: error.code === "PT409" ? "changed" : "failed" };
  return { ok: true };
}
