"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { WriteState } from "@/features/reader-auth/WriteForm";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { mailSoon } from "@/lib/mail/soon";
import { keepAnswer } from "@/lib/same-request";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { plainText } from "@/lib/text/plain";
import { APPEAL_MAX } from "./limits";

const schema = z.object({
  id: z.uuid(),
  locale: z.enum(["ne", "en"]).catch("ne"),
  body: plainText(APPEAL_MAX),
});

/**
 * The reader asks for one decision to be looked at again. The database accepts one for each, from
 * the reader it is about, and tells the author. Whatever goes wrong, the words come back.
 */
export async function sendAppeal(_previous: WriteState, form: FormData): Promise<WriteState> {
  const typed = String(form.get("body") ?? "").slice(0, 6000);
  const no = (answer: string) => keepAnswer<WriteState>({ answer, body: typed });
  const input = schema.safeParse(Object.fromEntries(form));
  if (!input.success) return no("invalid");
  if (!hasSupabaseEnv()) return no("failed");
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims || !viewerFromClaims(claims.claims)) return no("signIn");
  const { error } = await supabase.rpc("appeal_decision", {
    p_id: input.data.id,
    p_body: input.data.body,
  });
  if (error) return no(error.code === "23505" || error.code === "42501" ? "taken" : "failed");
  mailSoon();
  redirect(`/${input.data.locale}/account/notices/${input.data.id}?sent=1`);
}
