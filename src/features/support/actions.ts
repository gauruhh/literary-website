"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { WriteState } from "@/features/reader-auth/WriteForm";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv } from "@/lib/env";
import { mailSoon } from "@/lib/mail/soon";
import { keepAnswer } from "@/lib/same-request";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseSiteClient } from "@/lib/supabase/site";
import { plainText } from "@/lib/text/plain";
import { announce, readPictures, storePictures } from "./files";
import { forgetGuestKey, guestKey } from "./guest";
import { MESSAGE_MAX } from "./limits";

const schema = z.object({
  /** A reader's request; without it the guest's, from the key in their cookie. */
  id: z.uuid().optional(),
  body: plainText(MESSAGE_MAX),
});
const answerSchema = z.object({
  files: z.array(z.object({ id: z.string(), path: z.string() })).default([]),
});

/** The reader or guest writes back in a request. The database decides whose it is. */
export async function replyToRequest(_previous: WriteState, form: FormData): Promise<WriteState> {
  const body = String(form.get("body") ?? "").slice(0, 3 * MESSAGE_MAX);
  const no = (answer: string) => keepAnswer<WriteState>({ answer, body });
  const input = schema.safeParse({ id: form.get("id") ?? undefined, body });
  if (!input.success) return no("invalid");
  if (!hasSupabaseEnv()) return no("failed");

  const { id } = input.data;
  const key = id ? null : await guestKey();
  const own = id ? await createSupabaseServerClient({ bySite: true }) : null;
  if (own) {
    const { data: claims } = await own.auth.getClaims();
    if (!claims || !viewerFromClaims(claims.claims)) return no("signIn");
  }
  const client = own ?? createSupabaseSiteClient();
  if (!client || (!id && !key)) return no("gone");

  const pictures = await readPictures(form);
  if (pictures === null) return no("pictures");
  if (pictures === "busy") return no("failed");
  const { data, error } = await client.rpc("support_reply", {
    p_body: input.data.body,
    ...(id ? { p_id: id } : {}),
    ...(key ? { p_key: key } : {}),
    p_files: announce(pictures),
  });
  if (error) {
    return no(
      { PT429: "limited", PT409: "closed", "42501": "gone", "22023": "tooMany" }[error.code] ??
        "failed",
    );
  }
  const stored = await storePictures(client, answerSchema.parse(data).files, pictures);
  mailSoon();
  refresh();
  return keepAnswer<WriteState>({ ok: true, answer: stored ? "sent" : "picturesLost" });
}

const hideSchema = z.object({
  id: z.uuid(),
  hidden: z.enum(["1", "0"]),
  locale: z.enum(["ne", "en"]).catch("ne"),
});
/** Takes a finished request out of the reader's list, or puts it back. Nothing is deleted. */
export async function hideRequest(form: FormData): Promise<void> {
  const input = hideSchema.safeParse(Object.fromEntries(form));
  if (!input.success || !hasSupabaseEnv()) return;
  const { id, hidden, locale } = input.data;
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("support_hide", { p_id: id, p_hidden: hidden === "1" });
  redirect(`/${locale}/account/support`);
}

/** A guest closes their request on this device. */
export async function leaveRequest(form: FormData): Promise<void> {
  await forgetGuestKey();
  redirect(form.get("locale") === "en" ? "/en/help" : "/ne/help");
}
