"use server";

import { createHmac, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { readClientIpHeader, readContactEnv } from "@/lib/env";
import { sendContactMail } from "@/lib/mail/contact-mail";
import { createLimiter } from "./limit";
import { contactReader } from "./reader";
import { keepAnswer } from "./same-request";
import { contactSchema, type ContactState } from "./schema";

/**
 * Sends a signed-in reader's message to the author privately. Supabase confirms the account for
 * every message, and the name and address are the account's own: whatever a form says about its
 * sender is ignored. Nothing is stored: not in the database, not in a log. The form keeps what was typed until the provider has
 * accepted the message, and only then says that it was sent.
 */
const HOUR = 3_600_000;
const limiter = createLimiter();
// A new key with every start: the counters hold no address that could be read back.
const salt = randomBytes(32);
const mark = (kind: string, value: string) =>
  `${kind}:${createHmac("sha256", salt).update(value).digest("base64url")}`;

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

export async function sendMessage(
  _previous: ContactState,
  formData: FormData,
): Promise<ContactState> {
  return keepAnswer(await deliver(formData));
}

async function deliver(formData: FormData): Promise<ContactState> {
  // Handed back to the reader's own page only, so nothing typed is lost; never huge.
  const message = field(formData, "message").slice(0, 6000);

  const reader = await contactReader();
  if (!reader) return { answer: "signIn", message };

  // A script that fills every field learns nothing: it gets the ordinary answer.
  if (field(formData, "website") !== "") return { answer: "sent" };

  const { id, name, email } = reader;
  // Another account since the form was opened: the reader first sees whose name it will carry.
  if (field(formData, "account") !== email) {
    return { answer: "account", message, reader: { name, email } };
  }

  const input = contactSchema.safeParse({
    locale: field(formData, "locale"),
    name,
    email,
    message: field(formData, "message"),
  });
  if (!input.success) {
    // The account's own name and address are not the reader's to correct here.
    const words = input.error.issues.some((issue) => issue.path[0] === "message");
    return { answer: words ? "invalid" : "failed", message };
  }

  const env = readContactEnv();
  if (!env) return { answer: "unavailable", message };

  const header = readClientIpHeader();
  const address = header ? (await headers()).get(header) : null;
  const allowed = limiter.allow([
    ["everyone", { most: 30, within: HOUR }],
    [mark("reader", id), { most: 5, within: HOUR }],
    ...(address ? [[mark("address", address), { most: 5, within: HOUR }] as const] : []),
  ]);
  if (!allowed) return { answer: "limited", message };

  return (await sendContactMail(env, input.data))
    ? { answer: "sent" }
    : { answer: "failed", message };
}
