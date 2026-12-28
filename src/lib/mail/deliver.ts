import "server-only";
import { siteConfig } from "@/config/site";
import { readContactEnv, type ContactEnv } from "@/lib/env";
import { createSupabaseSiteClient } from "@/lib/supabase/site";
import { writeLetter, type Letter } from "./letters";

/** What became of one attempt: delivered to the provider, to be tried again, or never. */
export type Result = "sent" | "retry" | "refused";

const TIMEOUT_MS = 10_000;

/**
 * Hands one letter to the email provider (the shape of Resend's API, like contact-mail.ts). `id`
 * is the row's own: the provider delivers the same one once, however often it is tried.
 */
export async function sendLetter(
  env: ContactEnv,
  to: string,
  letter: Letter,
  id: string,
): Promise<Result> {
  try {
    const response = await fetch(env.apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": id,
      },
      body: JSON.stringify({
        from: env.from,
        to: [to],
        subject: letter.subject,
        html: letter.html,
        text: letter.text,
        ...(letter.unsubscribe
          ? {
              headers: {
                "List-Unsubscribe": `<${letter.unsubscribe}>`,
                "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
              },
            }
          : {}),
      }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) {
      await response.body?.cancel();
      return "sent";
    }
    const answer = await response.text().catch(() => "");
    // The same id with other words (a new link, one more reply): the first one has arrived.
    if (response.status === 409 && answer.includes("invalid_idempotent_request")) return "sent";
    // Only what is wrong with this letter ends it. A key, a limit or an outage does not.
    return response.status === 400 || response.status === 422 ? "refused" : "retry";
  } catch {
    return "retry";
  }
}

export type Delivery = { sent: number; later: number; failed: number };

/**
 * Sends what is due, important letters first, until nothing is left or the time is up. The
 * database hands every row to one caller at a time and checks again who may still be told what.
 * `only`: this one row, right after something was asked for. Null: email is not set up.
 */
export async function deliverMail({
  only,
  seconds = 20,
}: { only?: string; seconds?: number } = {}): Promise<Delivery | null> {
  const env = readContactEnv();
  const site = createSupabaseSiteClient();
  if (!env || !site) return null;
  const until = Date.now() + seconds * 1000;
  const done: Delivery = { sent: 0, later: 0, failed: 0 };
  while (Date.now() < until) {
    const { data, error } = await site.rpc("claim_mail", { p_limit: 5, p_only: only });
    if (error || !data?.length) break;
    // One after another: providers allow a few a second.
    for (const row of data) {
      const to = row.kind.startsWith("author_") ? env.to : row.address;
      const letter = await writeLetter(row, siteConfig.url).catch(() => null);
      const result = to && letter ? await sendLetter(env, to, letter, row.id) : "refused";
      await site.rpc("finish_mail", { p_id: row.id, p_claim: row.claim, p_result: result });
      done[result === "sent" ? "sent" : result === "retry" ? "later" : "failed"] += 1;
    }
    if (only) break;
  }
  return done;
}
