import "server-only";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Switches one reader's reply emails off, with the code from such an email and nothing else. */
export async function stopReplyEmails(code: unknown): Promise<boolean> {
  if (typeof code !== "string" || !UUID.test(code) || !hasSupabaseEnv()) return false;
  const { data, error } = await createSupabasePublicClient().rpc("stop_reply_emails", {
    p_token: code,
  });
  return !error && data === true;
}
