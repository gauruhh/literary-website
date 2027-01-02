"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { LIMITS } from "@/features/contact/limits";
import { CATEGORY_KEYS } from "@/features/support/categories";
import { announce, readPictures, storePictures } from "@/features/support/files";
import { MESSAGE_MAX } from "@/features/support/limits";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv, readClientIpHeader, readServerKey } from "@/lib/env";
import { deliverMail } from "@/lib/mail/deliver";
import { mailSoon } from "@/lib/mail/soon";
import { keepAnswer } from "@/lib/same-request";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseSiteClient } from "@/lib/supabase/site";
import { plainText } from "@/lib/text/plain";
import type { HelpField, HelpState, HelpValues } from "./state";

/**
 * Sends a request for help to the author privately, from anyone: people who cannot sign in need it
 * most (owner, 2026-12-28). It is stored with its conversation (migration 25), which sets the
 * number, the priority and the limits: five an hour for a reader, three for a guest's address, two
 * more for safety and privacy.
 *
 * Nothing is said about whether an address belongs to an account. What was typed goes back to the
 * same page until it has been stored.
 */
const schema = z.object({
  locale: z.enum(["ne", "en"]).catch("ne"),
  category: z.enum(CATEGORY_KEYS),
  message: plainText(MESSAGE_MAX),
});
const address = z.string().trim().max(LIMITS.email).pipe(z.email());

const answerSchema = z.object({
  outcome: z.enum(["sent", "confirm", "same", "notice"]),
  ref: z.string().optional(),
  id: z.string().nullish(),
  mail: z.string().nullish(),
  files: z.array(z.object({ id: z.string(), path: z.string() })).default([]),
});

export async function sendHelpRequest(_previous: HelpState, form: FormData): Promise<HelpState> {
  return keepAnswer(await store(form));
}

async function store(form: FormData): Promise<HelpState> {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  // A script that fills every field learns nothing: it gets the ordinary answer.
  if (text("website") !== "") return { answer: "sent" };
  const values: HelpValues = {
    category: text("category").slice(0, 40),
    email: text("email").slice(0, 300),
    message: text("message").slice(0, 3 * MESSAGE_MAX),
  };
  if (!hasSupabaseEnv()) return { answer: "unavailable", values };

  const own = await createSupabaseServerClient({ bySite: true });
  const { data: claims } = await own.auth.getClaims();
  const viewer = claims ? viewerFromClaims(claims.claims) : null;
  if (viewer?.isAdmin) return { answer: "author", values };
  // The page was opened signed in, and the session has ended since: not silently as a guest.
  if (!viewer && text("reader") === "1") return { answer: "signIn", values };

  const input = schema.safeParse({
    locale: text("locale"),
    category: text("category"),
    message: text("message"),
  });
  const email = viewer ? null : address.safeParse(text("email"));
  if (!input.success || email?.success === false) {
    const named = new Set(input.error?.issues.map((issue) => issue.path[0]));
    const fields: HelpField[] = (["category", "message"] as const).filter((name) =>
      named.has(name),
    );
    if (email?.success === false) fields.push("email");
    return { answer: "invalid", fields, values };
  }
  const client = viewer ? own : createSupabaseSiteClient();
  if (!client) return { answer: "unavailable", values };

  const pictures = await readPictures(form);
  if (pictures === null) return { answer: "pictures", values };
  if (pictures === "busy") return { answer: "failed", values };

  const { data, error } = await client.rpc("support_send", {
    p_category: input.data.category,
    p_body: input.data.message,
    p_locale: input.data.locale,
    ...(email?.data ? { p_email: email.data } : {}),
    ...(viewer ? {} : await networkMark()),
    p_files: announce(pictures),
  });
  if (error) {
    const answer =
      error.code === "PT429" ? "limited" : error.code === "PGRST202" ? "unavailable" : "failed";
    return { answer, values };
  }
  const result = answerSchema.safeParse(data).data;
  if (!result) return { answer: "failed", values };
  const { outcome, ref: reference, id, mail, files } = result;
  if (outcome === "notice") return { answer: "notice", values };
  if (outcome === "same") {
    return { answer: "same", ...(reference ? { reference } : {}), ...(id ? { id } : {}) };
  }
  const stored = await storePictures(client, files, pictures);
  // The confirmation now, so the page can say truthfully whether it was accepted; the rest later.
  const delivery = mail ? await deliverMail({ only: mail, seconds: 8 }).catch(() => null) : null;
  mailSoon();
  return {
    answer: outcome,
    ...(reference ? { reference } : {}),
    ...(id ? { id } : {}),
    mailed: delivery?.sent === 1,
    picturesLost: !stored,
  };
}

/** The network as a keyed fingerprint: the database counts it for an hour and never sees more. */
async function networkMark(): Promise<{ p_network?: string }> {
  const header = readClientIpHeader();
  const key = readServerKey();
  const from = header && key ? (await headers()).get(header)?.trim() : null;
  return from && key
    ? { p_network: createHmac("sha256", key).update(`network:${from}`).digest("hex") }
    : {};
}
