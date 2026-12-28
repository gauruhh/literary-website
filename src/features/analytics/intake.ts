import "server-only";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { viewerFromClaims } from "@/lib/auth/claims";
import { hasSupabaseEnv, readAnalyticsEnv, type AnalyticsEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readChoice } from "../consent/choice";
import { BEACON_MAX_BYTES, PAGE_KINDS } from "./beacon";

/**
 * The `/v` intake (Phase 6, plan section 3 and amendments A2–A5, A8). Decides whether a beacon
 * is counted and, if so, calls public.record_visit with only:
 *   - the pre-hash: HMAC-SHA-256, keyed with the server-only ANALYTICS_HASH_KEY, of the
 *     visitor's address and user agent (computed in memory; neither is stored, passed on or
 *     logged, and the database never receives them);
 *   - the validated page kind, language, work or collection id and referring host.
 * The reader's own session goes with the call (the cookie client) so that a protected read is
 * accepted only when the reader may read the work now (A3); the database uses it for that check
 * only. Nothing here logs anything about the request.
 */

export type IntakeOutcome =
  | "recorded"
  | "unconfigured"
  | "cross-site"
  | "prefetch"
  | "privacy-signal"
  | "no-consent"
  | "bot"
  | "no-address"
  | "too-large"
  | "invalid"
  | "administrator"
  | "failed";

// Crawlers, previewers, monitors, HTTP libraries and automated browsers (their own words).
const BOT_AGENT =
  /bot\b|bot\/|crawl|spider|slurp|scrape|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|whatsapp|telegram|discord|curl\/|wget|python|httpclient|okhttp|go-http|java\/|node-fetch|axios|undici|postman|insomnia|monitor|uptime|pingdom|phantom|selenium|puppeteer|playwright/i;

/** Reasons to ignore a request, from its headers alone (null: go on). */
export function screenRequest(headers: Headers): IntakeOutcome | null {
  const site = headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return "cross-site";
  const origin = headers.get("origin");
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!origin || !host) return "cross-site";
  try {
    if (new URL(origin).host.toLowerCase() !== host.split(",")[0]!.trim().toLowerCase()) {
      return "cross-site";
    }
  } catch {
    return "cross-site";
  }
  const purpose = `${headers.get("sec-purpose") ?? ""} ${headers.get("purpose") ?? ""}`;
  if (/prefetch|prerender/i.test(purpose)) return "prefetch";
  if (headers.get("sec-gpc") === "1" || headers.get("dnt") === "1") return "privacy-signal";
  // Optional analytics need an agreement, kept in this browser: silence is not one.
  if (readChoice(headers.get("cookie")) !== "all") return "no-consent";
  const agent = headers.get("user-agent") ?? "";
  if (!agent || BOT_AGENT.test(agent)) return "bot";
  return null;
}

/**
 * The visitor's address from the configured header (the first entry of a list such as
 * X-Forwarded-For), or null when absent or not an address.
 */
export function clientAddress(headers: Headers, header: string): string | null {
  const value = headers.get(header)?.split(",")[0]?.trim() ?? "";
  return /^[0-9a-fA-F:.]{2,45}$/.test(value) && /[.:]/.test(value) ? value.toLowerCase() : null;
}

/** HMAC-SHA-256 of address and user agent: 64 hex characters, the only thing passed on. */
export function visitorPrehash(hashKey: string, address: string, userAgent: string): string {
  return createHmac("sha256", Buffer.from(hashKey, "hex"))
    .update(`${address}\n${userAgent}`, "utf8")
    .digest("hex");
}

const beaconSchema = z
  .object({
    e: z.enum(["view", "read"]),
    k: z.enum(PAGE_KINDS),
    l: z.enum(["ne", "en"]),
    w: z.uuid().optional(),
    c: z.uuid().optional(),
    // A host name; the database stores anything that is not a plain host name as "other".
    r: z.string().min(1).max(253).optional(),
  })
  .strict();

export type Beacon = z.infer<typeof beaconSchema>;

export function parseBeacon(text: string): Beacon | null {
  try {
    const result = beaconSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** The body as text, or null when it is larger than `max` bytes (reading stops there). */
export async function readLimitedText(request: Request, max: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > max) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export async function recordBeacon(
  request: Request,
  env: AnalyticsEnv | null = readAnalyticsEnv(),
): Promise<IntakeOutcome> {
  if (!env || !hasSupabaseEnv()) return "unconfigured";
  const screened = screenRequest(request.headers);
  if (screened) return screened;
  const address = clientAddress(request.headers, env.clientIpHeader);
  if (!address) return "no-address";
  const text = await readLimitedText(request, BEACON_MAX_BYTES);
  if (text === null) return "too-large";
  const beacon = parseBeacon(text);
  if (!beacon) return "invalid";

  const supabase = await createSupabaseServerClient();
  // The administrator's own visits are not counted; the claims are used for nothing else.
  const { data } = await supabase.auth.getClaims();
  if (viewerFromClaims(data?.claims)?.isAdmin) return "administrator";

  const { error } = await supabase.rpc("record_visit", {
    p_prehash: visitorPrehash(env.hashKey, address, request.headers.get("user-agent") ?? ""),
    p_event: beacon.e,
    p_page_kind: beacon.k,
    p_locale: beacon.l,
    p_work_id: beacon.w,
    p_collection_id: beacon.c,
    p_referrer_host: beacon.r,
  });
  return error ? "failed" : "recorded";
}
