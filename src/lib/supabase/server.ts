import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { readPublicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Uses the publishable key and the reader's session cookies, so every query runs as that
 * reader (or as anon) and Postgres RLS decides what is allowed (CLAUDE.md rule 3).
 *
 * Never trust getSession() on the server; use getClaims() (verified JWT) — see
 * src/lib/auth/session.ts.
 */
export async function createSupabaseServerClient() {
  // Per-user data is never prerendered: wait for the real request before the client reads the
  // session (supabase-js checks token expiry with Date.now(), which Cache Components refuses
  // to evaluate in a prerender).
  await connection();
  const env = readPublicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet)
              cookieStore.set(name, value, options);
          } catch {
            // Called from a Server Component, where cookies are read-only. The proxy refreshes
            // the session and writes the cookies on the response instead.
          }
        },
      },
    },
  );
}
