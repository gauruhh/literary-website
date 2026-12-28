"use server";

import { headers } from "next/headers";
import { readClientIpHeader, readContactEnv } from "@/lib/env";
import { sendMail } from "@/lib/mail/contact-mail";
import { keepAnswer } from "@/lib/same-request";
import { createLimiter, mark } from "../contact/limit";
import { helpText } from "./mail";
import { helpSchema } from "./schema";
import type { HelpField, HelpState, HelpValues } from "./topics";

/**
 * Sends a request for help to the author privately, from anyone: people who cannot sign in need it
 * most (owner, decision 1, 2026-12-28).
 *
 * - The address is whatever was typed. Nothing is looked up, nothing is said about it, and no
 *   email is ever sent to it from here, so the form can neither tell who has an account nor be used
 *   to write to a stranger.
 * - Its limits are its own: a flood here never uses up what readers with an account may send.
 * - Nothing is stored or logged; what was typed goes back to the same page until it is sent.
 */
const HOUR = 3_600_000;
const limiter = createLimiter();
const FIELDS = ["reason", "original", "page", "email", "message"] as const;

export async function sendHelpRequest(_previous: HelpState, form: FormData): Promise<HelpState> {
  return keepAnswer(await deliver(form));
}

async function deliver(form: FormData): Promise<HelpState> {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  // A script that fills every field learns nothing: it gets the ordinary answer.
  if (text("website") !== "") return { answer: "sent" };

  const values: HelpValues = Object.fromEntries(
    FIELDS.map((name) => [name, text(name).slice(0, 6000)]),
  );
  const input = helpSchema.safeParse({
    locale: text("locale"),
    topic: text("topic"),
    ...Object.fromEntries(FIELDS.map((name) => [name, text(name)])),
  });
  if (!input.success) {
    const named = new Set(input.error.issues.map((issue) => issue.path[0]));
    const fields: HelpField[] = FIELDS.filter((name) => named.has(name));
    // Without a field to correct, the form itself was not ours.
    return fields.length > 0 ? { answer: "invalid", fields, values } : { answer: "failed", values };
  }

  const env = readContactEnv();
  if (!env) return { answer: "unavailable", values };

  const header = readClientIpHeader();
  const address = header ? (await headers()).get(header) : null;
  const allowed = limiter.allow([
    ["everyone", { most: 30, within: HOUR }],
    [mark("reply", input.data.email.toLowerCase()), { most: 3, within: HOUR }],
    ...(address ? [[mark("address", address), { most: 5, within: HOUR }] as const] : []),
  ]);
  if (!allowed) return { answer: "limited", values };

  return (await sendMail(env, helpText(input.data)))
    ? { answer: "sent" }
    : { answer: "failed", values };
}
