/*
 * Real 404s for public reading addresses (OI-26, Phase 4 R1).
 *
 * With Cache Components, a work, chapter or collection page is a partial prerender: its static
 * shell (the locale layout) is sent before the page looks the slug up, so a `notFound()` in the
 * page can no longer change the status from 200. Next.js documents a check in the proxy as the
 * way to get a real 404 (`docs/01-app/03-api-reference/04-functions/not-found.mdx`, 16.4).
 *
 * The proxy asks this module whether the address exists, as `anon` through the Data API, so RLS
 * alone decides: drafts, Trash, unpublished chapters and the chapters of unpublished works do
 * not exist here, exactly as on the page. Only the existence of an id is read, never content.
 *
 * Failure policy: any error answers "unknown" and the page renders as before (its own
 * `notFound()` still hides anything unpublished). A lookup can make a status wrong for a few
 * seconds (see the cache below); it can never expose content.
 */

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** The slug rule of every public address (works, chapters, collections). */
export const isSlug = (value: string) => value.length <= 120 && SLUG.test(value);

export type PublicAddress =
  | { kind: "work"; locale: string; work: string }
  | { kind: "chapter"; locale: string; work: string; chapter: string }
  | { kind: "collection"; locale: string; collection: string };

const ADDRESS = /^\/(ne|en)\/(works|collections)\/([^/]+)(?:\/([^/]+))?\/?$/;

/** The reading address a pathname names, or null for every other page. */
export function parsePublicAddress(pathname: string): PublicAddress | null {
  const match = ADDRESS.exec(pathname);
  if (!match) return null;
  const [, locale, section, first, second] = match as unknown as [
    string,
    string,
    string,
    string,
    string | undefined,
  ];
  let slug: string;
  try {
    slug = decodeURIComponent(first);
  } catch {
    slug = first;
  }
  if (section === "collections") {
    return second === undefined ? { kind: "collection", locale, collection: slug } : null;
  }
  if (second === undefined) return { kind: "work", locale, work: slug };
  let chapter: string;
  try {
    chapter = decodeURIComponent(second);
  } catch {
    chapter = second;
  }
  return { kind: "chapter", locale, work: slug, chapter };
}

/** The Data API query (path and query string) that finds the address's row, if public. */
export function existenceQuery(address: PublicAddress): string | null {
  const slugs =
    address.kind === "chapter"
      ? [address.work, address.chapter]
      : [address.kind === "work" ? address.work : address.collection];
  if (!slugs.every(isSlug)) return null;
  // The same conditions as src/features/reading/queries.ts (a title and a publication date).
  switch (address.kind) {
    case "work":
      // C7: every listed work, protected ones included (their row is readable only with
      // access, but their landing page is public). The catalogue function returns listed works
      // only, with an allow-list of fields; the slug is validated above.
      return `rpc/catalogue_works?p_slugs=%7B${address.work}%7D&select=id&limit=1`;
    case "chapter":
      return (
        `works?select=id,work_sections!inner(id)&slug=eq.${address.work}` +
        `&title=not.is.null&published_at=not.is.null` +
        `&work_sections.slug=eq.${address.chapter}&work_sections.title=not.is.null&limit=1`
      );
    case "collection":
      return `collections?select=id&slug=eq.${address.collection}&limit=1`;
  }
}

export type Existence = "exists" | "missing" | "unknown";

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/*
 * A small per-instance cache keeps repeated views of one published address to one lookup
 * every few seconds. Only "exists" is cached: a newly published work answers 200 at once.
 * After unpublishing, the status may stay 200 for at most EXISTS_TTL_MS while the page itself
 * already shows only the not-found page (its own reads are invalidated immediately).
 */
const EXISTS_TTL_MS = 5_000;
const MAX_ENTRIES = 500;
const TIMEOUT_MS = 1_500;
const cache = new Map<string, number>();

export function clearExistenceCache() {
  cache.clear();
}

export async function publicAddressExists(
  address: PublicAddress,
  env: { url: string; key: string },
  fetcher: Fetcher = fetch,
  now: () => number = Date.now,
): Promise<Existence> {
  const query = existenceQuery(address);
  // Not a valid slug: no page can exist there (the page would return null without a query).
  if (query === null) return "missing";

  if ((cache.get(query) ?? 0) > now()) return "exists";

  let value: Exclude<Existence, "unknown">;
  try {
    const response = await fetcher(`${env.url}/rest/v1/${query}`, {
      headers: { apikey: env.key, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return "unknown";
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) return "unknown";
    value = rows.length > 0 ? "exists" : "missing";
  } catch {
    return "unknown";
  }

  if (value === "exists") {
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
    cache.set(query, now() + EXISTS_TTL_MS);
  }
  return value;
}
