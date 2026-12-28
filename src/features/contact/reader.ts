import "server-only";
import { verifiedUser } from "@/lib/auth/session";
import { LIMITS } from "./limits";

export type ContactReader = { id: string; name: string; email: string };

/**
 * Who is writing: the address and name of the signed-in account, confirmed by Supabase for this
 * very request; null for anyone else. The form shows them, and sending asks again: what a form
 * says about its sender is never believed.
 */
export async function contactReader(): Promise<ContactReader | null> {
  const user = await verifiedUser();
  if (!user) return null;
  const { data: profile } = await user.supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();
  // Without a name the address stands for it, so the author always sees who wrote.
  const name = profile?.display_name.trim() || user.email;
  return { id: user.id, email: user.email, name: name.slice(0, LIMITS.name) };
}
