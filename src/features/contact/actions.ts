"use server";

import { createHmac, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { readClientIpHeader, readContactEnv } from "@/lib/env";
import { sendContactMail } from "@/lib/mail/contact-mail";
import { createLimiter } from "./limit";
import { contactSchema, type ContactField, type ContactState } from "./schema";

/**
 * Sends a reader's message to the author privately. No account is needed and nothing is stored:
 * not in the database, not in a log. The form keeps what was typed until the provider has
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
  // A script that fills every field learns nothing: it gets the ordinary answer.
  if (field(formData, "website") !== "") return { answer: "sent" };

  const typed = {
    name: field(formData, "name"),
    email: field(formData, "email"),
    message: field(formData, "message"),
  };
  // Handed back to the reader's own page only, so nothing typed is lost; never huge.
  const values = Object.fromEntries(
    Object.entries(typed).map(([name, value]) => [name, value.slice(0, 6000)]),
  ) as Record<ContactField, string>;

  const input = contactSchema.safeParse({ ...typed, locale: field(formData, "locale") });
  if (!input.success) {
    const wrong = input.error.issues.map((issue) => issue.path[0]);
    const fields = (["name", "email", "message"] as const).filter((name) => wrong.includes(name));
    return { answer: "invalid", fields, values };
  }

  const env = readContactEnv();
  if (!env) return { answer: "unavailable", values };

  const header = readClientIpHeader();
  const address = header ? (await headers()).get(header) : null;
  const allowed = limiter.allow([
    ["everyone", { most: 30, within: HOUR }],
    [mark("email", input.data.email.toLowerCase()), { most: 5, within: HOUR }],
    ...(address ? [[mark("address", address), { most: 5, within: HOUR }] as const] : []),
  ]);
  if (!allowed) return { answer: "limited", values };

  return (await sendContactMail(env, input.data))
    ? { answer: "sent" }
    : { answer: "failed", values };
}
