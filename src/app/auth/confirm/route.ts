import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  afterConfirm,
  carriedReturn,
  confirmTypeSchema,
  nextPathSchema,
  withReturn,
} from "@/features/reader-auth/schema";
import { siteConfig } from "@/config/site";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Email links (sign-up confirmation and password reset, Phase 5 C1). The templates in
 * supabase/templates link here with a one-time `token_hash`; verifying it starts the session
 * in this browser, so a link also works when opened in another browser than the form.
 *
 * Every response is private and never cached. `next` is used only when it is a path on this
 * site under /ne or /en; anything else falls back to the account page. A new reader's `next` is
 * the account page with the reading page inside it (AUTH-01): that inner address must be a work
 * or a chapter, is opened directly, and survives an expired link through the sign-in page.
 */
const tokenHash = z
  .string()
  .min(8)
  .max(256)
  .regex(/^[A-Za-z0-9_-]+$/);

/**
 * `next` as a path: the templates pass the full address the action asked for. Only this site's
 * own origin is accepted; anything else is dropped (no open redirect).
 */
function samePath(value: string | null, origin: string): string | undefined {
  if (!value) return undefined;
  if (value.startsWith("/")) return value;
  const url = URL.parse(value);
  const allowed = [origin, URL.parse(siteConfig.url)?.origin];
  return url && allowed.includes(url.origin) ? `${url.pathname}${url.search}` : undefined;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const type = confirmTypeSchema.safeParse(params.get("type"));
  const token = tokenHash.safeParse(params.get("token_hash"));
  const next = nextPathSchema.safeParse(samePath(params.get("next"), request.nextUrl.origin));
  const locale = next.success && next.data.startsWith("/en") ? "en" : "ne";

  const asked = next.success ? next.data : undefined;
  let target = withReturn(`/${locale}/account/sign-in?link=invalid`, carriedReturn(asked));
  if (type.success && token.success && hasSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({
      type: type.data,
      token_hash: token.data,
    });
    if (!error) {
      // A new account's language is the one used to sign up (FR-19; sign-up stores it in the
      // account's metadata), so its first sign-in does not switch an English reader to Nepali.
      const signedUpIn = data.user?.user_metadata?.locale;
      if (type.data === "signup" && data.user && (signedUpIn === "en" || signedUpIn === "ne")) {
        await supabase
          .from("profile_settings")
          .update({ preferred_locale: signedUpIn })
          .eq("user_id", data.user.id);
      }
      target = afterConfirm(type.data, locale, asked);
    }
  }

  // A relative Location keeps the browser on the host it used: the session cookie was just set
  // for that host, and the server's own idea of its origin (request.url) can differ from it
  // (for example `localhost` against `127.0.0.1`), which would lose the session.
  const response = new NextResponse(null, { status: 303, headers: { Location: target } });
  response.headers.set("Cache-Control", "private, no-cache, no-store, max-age=0, must-revalidate");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
