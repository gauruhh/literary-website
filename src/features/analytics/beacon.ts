import { asksNotToBeCounted, type PrivacySignals } from "../consent/signal";

/**
 * Phase 6 visitor analytics: what the browser sends and when it may send it (shared by the
 * beacon island and the `/v` route's validation). Plan: docs/plans/phase-6-plan.md, section 3
 * and the binding decisions in section 13.
 *
 * The body names only the page kind, the interface language, the work or collection id and,
 * on the first page of a visit from another site, that site's host name. Never the address,
 * the query string, a search query, the text, a key or anything about an account.
 */

export const PAGE_KINDS = [
  "home",
  "listing",
  "work",
  "chapter",
  "collection",
  "search",
  "reading",
] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

export type BeaconTarget = {
  kind: PageKind;
  locale: "ne" | "en";
  /** The work (work, chapter and reading pages). */
  work?: string;
  /** The collection (collection pages). */
  collection?: string;
};

export type BeaconEvent = "view" | "read";

/** Same-origin intake route. */
export const BEACON_PATH = "/v";
/** The intake route ignores any body larger than this. */
export const BEACON_MAX_BYTES = 1024;
/** Dispatched (bubbling) by a paged reader when its last page is on screen. */
export const READING_END_EVENT = "readingend";

/**
 * The referring site's host name, only when it is another site (D: never a path or query).
 * Returns undefined for this site, for no referrer and for anything that is not http(s).
 */
export function referrerHost(referrer: string, ownHost: string): string | undefined {
  if (!referrer) return undefined;
  try {
    const url = new URL(referrer);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    const host = url.hostname.toLowerCase();
    return host && url.host.toLowerCase() !== ownHost.toLowerCase() ? host : undefined;
  } catch {
    return undefined;
  }
}

/** The JSON body of one beacon. */
export function beaconBody(
  target: BeaconTarget,
  event: BeaconEvent,
  referrer?: string,
  touch = false,
): string {
  return JSON.stringify({
    e: event,
    k: target.kind,
    l: target.locale,
    ...(target.work ? { w: target.work } : {}),
    ...(target.collection ? { c: target.collection } : {}),
    ...(referrer && event === "view" ? { r: referrer } : {}),
    // An iPad calls itself a Mac; only this tells the server that the Mac has a touch screen.
    ...(touch ? { t: 1 } : {}),
  });
}

/**
 * D1: a visitor who sends Global Privacy Control or Do Not Track is not counted at all; no
 * beacon is sent. Browsers without sendBeacon send nothing either.
 */
export function mayCount(
  navigator: PrivacySignals & { sendBeacon?: unknown },
  windowDoNotTrack?: string | null,
): boolean {
  if (asksNotToBeCounted(navigator, windowDoNotTrack)) return false;
  return typeof navigator.sendBeacon === "function";
}
