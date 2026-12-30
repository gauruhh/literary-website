import "server-only";
import { verifiedUser } from "@/lib/auth/session";
import { readerState } from "@/features/reader-auth/account-data";
import { LIMITS } from "./limits";

/** `age`: this account has still to declare it (migration 31); writing waits for that. */
export type ContactReader = { id: string; name: string; email: string; age: boolean };

/**
 * Who is writing: the address and name of the signed-in account, confirmed by Supabase for this
 * very request; null for anyone else. The form shows them, and sending asks again: what a form
 * says about its sender is never believed.
 */
export async function contactReader(): Promise<ContactReader | null> {
  const user = await verifiedUser();
  if (!user) return null;
  const [{ data: profile }, { age }] = await Promise.all([
    user.supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    readerState(user.supabase),
  ]);
  // Without a name the address stands for it, so the author always sees who wrote.
  const name = profile?.display_name.trim() || user.email;
  return { id: user.id, email: user.email, name: name.slice(0, LIMITS.name), age };
}
