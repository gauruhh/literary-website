import "server-only";
import { createHash } from "node:crypto";
import type { ContactEnv } from "@/lib/env";

/**
 * Sends one contact message through the email provider's HTTPS API. The request has the shape of
 * Resend's API; another provider needs only this function changed. Plain text, one recipient.
 *
 * - The reader's address goes into `reply_to` only, never into the sender.
 * - The same message sent again (a retry after a lost answer) carries the same idempotency key,
 *   so the provider delivers it once.
 * - True only when the provider says it has accepted the message.
 * - Nothing about the message, the reader or the provider's answer is logged or returned.
 */
export type ContactMessage = { name: string; email: string; message: string; locale: "ne" | "en" };

const TIMEOUT_MS = 10_000;

export async function sendContactMail(env: ContactEnv, mail: ContactMessage): Promise<boolean> {
  const body = {
    from: env.from,
    to: [env.to],
    reply_to: mail.email,
    subject: `Gauruh: a message from ${mail.name}`,
    text: [
      `Name: ${mail.name}`,
      `Email: ${mail.email}`,
      `Page: ${mail.locale === "ne" ? "Nepali" : "English"}`,
      "",
      mail.message,
    ].join("\n"),
  };
  const payload = JSON.stringify(body);
  try {
    const response = await fetch(env.apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": createHash("sha256").update(payload).digest("hex"),
      },
      body: payload,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel();
    return response.ok;
  } catch {
    return false;
  }
}
