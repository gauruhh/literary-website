/**
 * HTTP rules of the media routes (Phase 3 M5 checkpoint 2; owner decisions on caching,
 * 2026-12-04). Pure functions, unit-tested in http.test.ts:
 *
 * - Published derived files: `Cache-Control: private, no-cache` with a fingerprint ETag. A
 *   browser may keep a copy but must ask again every time; the route re-checks publication
 *   before it answers 304 or sends any byte. Shared caches never store it.
 * - Administrator originals: `private, no-store`, always a download.
 * - Every response: the type from the database row, `nosniff`, a restrictive CSP.
 */

export type ByteRange = { start: number; end: number };

export type RangeDecision =
  { kind: "full" } | { kind: "partial"; range: ByteRange } | { kind: "unsatisfiable" };

/**
 * Parses a `Range` header for a resource of `size` bytes (RFC 9110 §14). Only one range is
 * served. Several ranges, other units or bad syntax are ignored (the whole file is sent, as
 * the RFC allows); a well-formed range that starts past the end is unsatisfiable (416).
 */
export function parseRange(header: string | null, size: number): RangeDecision {
  if (!header) return { kind: "full" };
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return { kind: "full" };
  const [, first, last] = match;
  if (first === "" && last === "") return { kind: "full" };
  if (first === "") {
    // Suffix: the last N bytes.
    const length = Number(last);
    if (!Number.isSafeInteger(length)) return { kind: "full" };
    if (length === 0 || size === 0) return { kind: "unsatisfiable" };
    return { kind: "partial", range: { start: Math.max(0, size - length), end: size - 1 } };
  }
  const start = Number(first);
  const end = last === "" ? size - 1 : Number(last);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return { kind: "full" };
  if (last !== "" && end < start) return { kind: "full" }; // invalid syntax: ignore
  if (start >= size) return { kind: "unsatisfiable" };
  return { kind: "partial", range: { start, end: Math.min(end, size - 1) } };
}

/** True when an `If-None-Match` header matches the ETag (weak comparison, RFC 9110 §13.1.2). */
export function etagMatches(ifNoneMatch: string | null, etag: string | null): boolean {
  if (!ifNoneMatch || !etag) return false;
  const bare = (tag: string) => tag.trim().replace(/^W\//, "");
  const mine = bare(etag);
  return ifNoneMatch.split(",").some((tag) => tag.trim() === "*" || bare(tag) === mine);
}

/** Makes a validator from Storage's ETag, always quoted (Storage may return it bare). */
export function normaliseEtag(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const weak = trimmed.startsWith("W/");
  const tag = weak ? trimmed.slice(2) : trimmed;
  const quoted = tag.startsWith('"') && tag.endsWith('"') ? tag : `"${tag.replace(/"/g, "")}"`;
  return weak ? `W/${quoted}` : quoted;
}

/**
 * A `Content-Disposition` value that is safe whatever the stored name contains: an ASCII
 * fallback with only harmless characters, plus the exact name in RFC 8187 encoding.
 */
export function contentDisposition(
  type: "inline" | "attachment",
  filename: string,
  fallbackExt: string,
): string {
  const base = filename
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f/\\]/g, "")
    .trim();
  const name = base.length > 0 ? base.slice(0, 200) : `file.${fallbackExt}`;
  const ascii =
    name
      .normalize("NFKD")
      .replace(/[^\x20-\x7e]/g, "")
      .replace(/["%;\\]/g, "")
      .trim() || `file.${fallbackExt}`;
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** Headers common to every media response. */
export function baseMediaHeaders(mime: string): Record<string, string> {
  return {
    "Content-Type": mime,
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    // Nothing in a media response may run or load anything. Images are additionally
    // sandboxed; PDFs are not, because browsers refuse to show a sandboxed PDF inline.
    "Content-Security-Policy":
      mime === "application/pdf"
        ? "default-src 'none'; frame-ancestors 'self'"
        : "default-src 'none'; frame-ancestors 'self'; sandbox",
  };
}

export const CACHE_PUBLISHED = "private, no-cache";
export const CACHE_NONE = "private, no-store";
