"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { DECISION_CLOCK } from "@/features/decisions/decision";
import { SESSION_EXPIRED, studioClient } from "@/lib/auth/studio";
import { cacheTags } from "@/lib/cache-tags";
import { dayStart, today } from "@/lib/i18n/zoned";
import { mailSoon } from "@/lib/mail/soon";
import { plainText } from "@/lib/text/plain";
import { draft, withoutStatus } from "./policy";

/*
 * Publishing a policy (owner, 2026-12-28; administrator with the second factor only). The text is
 * the one in the site's own files, in both languages, exactly as the author approved it: nothing
 * is typed here but the summaries. The database keeps every version for good, asks for 14 days
 * before a significant change, and tells readers.
 */
export type PolicyActionState = { error?: string; done?: string };

const number = z.string().regex(/^[1-9]\d{0,2}\.\d{1,3}$/);
const schema = z.object({
  policy: z.enum(["privacy", "terms"]),
  version: number,
  change: z.enum(["first", "significant", "minor"]),
  effective: z.string(),
  summaryEn: plainText(2000),
  summaryNe: plainText(2000),
  urgent: z.union([z.literal(""), plainText(500).pipe(z.string().trim().min(10))]),
});

const PROBLEM: Record<string, string> = {
  "23514":
    "A significant change needs at least 14 days’ notice. Choose a later day, or give the urgent legal or security reason.",
  "22023":
    "This version cannot be published now: its number must be higher than the last one, the first version is always the first, and nothing can overtake a version that is already announced.",
};

export async function publishPolicy(
  _previous: PolicyActionState,
  form: FormData,
): Promise<PolicyActionState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const input = schema.safeParse(Object.fromEntries(form));
  if (!input.success) {
    return {
      error:
        "Fill in the version (like 1.0) and a short summary in both languages. An urgent reason needs 10 to 500 characters.",
    };
  }
  const { policy, version, change, effective, summaryEn, summaryNe, urgent } = input.data;
  // Today means now; any other day begins at midnight on the author's clock.
  const at =
    change === "minor" || effective === today(DECISION_CLOCK)
      ? new Date().toISOString()
      : dayStart(effective, DECISION_CLOCK);
  if (!at) return { error: "Choose the day it takes effect." };
  const { error } = await supabase.rpc("publish_policy", {
    p_policy: policy,
    p_version: version,
    p_change: change,
    p_effective_at: at,
    p_summary_en: summaryEn,
    p_summary_ne: summaryNe,
    p_text_en: withoutStatus(draft(policy, "en")).normalize("NFC"),
    p_text_ne: withoutStatus(draft(policy, "ne")).normalize("NFC"),
    ...(urgent ? { p_urgent_reason: urgent } : {}),
  });
  // Also after a refusal: the page may show something that has changed meanwhile.
  updateTag(cacheTags.policies);
  if (error) return { error: PROBLEM[error.code] ?? "It was not published. Try again." };
  refresh();
  if (change === "significant") mailSoon();
  return {
    done:
      change === "significant"
        ? "Published. Readers are being told; visitors see a line at the top of every page until it takes effect."
        : "Published.",
  };
}

export async function withdrawPolicy(
  _previous: PolicyActionState,
  form: FormData,
): Promise<PolicyActionState> {
  const supabase = await studioClient();
  if (!supabase) return { error: SESSION_EXPIRED };
  const input = z
    .object({ policy: z.enum(["privacy", "terms"]), version: number })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "The request could not be read." };
  const { error } = await supabase.rpc("withdraw_policy", {
    p_policy: input.data.policy,
    p_version: input.data.version,
  });
  updateTag(cacheTags.policies);
  if (error) return { error: "It could not be withdrawn: it may apply already." };
  refresh();
  return { done: "Withdrawn. Notices and emails that had not gone out are cancelled." };
}
