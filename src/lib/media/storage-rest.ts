import "server-only";
import { readPublicEnv } from "@/lib/env";

/*
 * Storage REST calls for the media pipeline and the media routes. Always with the publishable
 * key plus, when someone is signed in, THEIR access token: Storage applies the same RLS
 * policies as the database (migration 10b, section 11), so a request can never read or write
 * more than that person may. No service-role key exists in this application (CLAUDE.md rule 3).
 *
 * Plain fetch instead of supabase-js because:
 * - uploads must store `Cache-Control: no-cache` exactly (supabase-js would send
 *   `max-age=no-cache`, owner decision 2026-12-04: no-cache uploads);
 * - downloads must pass Range and If-None-Match through and stream the body.
 */

export const MEDIA_BUCKET = "media-private";

export const originalPath = (id: string, ext: string) => `originals/${id}.${ext}`;
export const derivedPath = (id: string, ext: string) => `derived/${id}.${ext}`;

function headers(token: string | null): Record<string, string> {
  const env = readPublicEnv();
  const result: Record<string, string> = { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
  if (token) result.Authorization = `Bearer ${token}`;
  return result;
}

const objectUrl = (path: string) =>
  `${readPublicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/authenticated/${MEDIA_BUCKET}/${path}`;

/** Uploads a new object (never overwrites). Returns true on success. */
export async function uploadObject(
  token: string,
  path: string,
  body: Uint8Array,
  contentType: string,
): Promise<boolean> {
  const url = `${readPublicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${MEDIA_BUCKET}/${path}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      ...headers(token),
      "Content-Type": contentType,
      "Cache-Control": "no-cache",
      "x-upsert": "false",
    },
    body: new Uint8Array(body),
    cache: "no-store",
  });
  await response.body?.cancel();
  return response.ok;
}

/** Downloads a whole object as the given user (null = visitor). Null when not readable. */
export async function downloadObject(token: string | null, path: string): Promise<Buffer | null> {
  const response = await fetch(objectUrl(path), { headers: headers(token), cache: "no-store" });
  if (!response.ok) {
    await response.body?.cancel();
    return null;
  }
  return Buffer.from(await response.arrayBuffer());
}

/**
 * Starts a download for the media routes, passing a single normalised byte range and the
 * client's validator. Storage checks RLS itself, so a 200/206/304 from it is a second,
 * independent authorisation of the same rule the route applied.
 */
export function fetchObject(
  token: string | null,
  path: string,
  options: {
    range?: { start: number; end: number };
    ifNoneMatch?: string | null;
    signal?: AbortSignal;
  },
): Promise<Response> {
  const extra: Record<string, string> = {};
  if (options.range) extra.Range = `bytes=${options.range.start}-${options.range.end}`;
  if (options.ifNoneMatch) extra["If-None-Match"] = options.ifNoneMatch;
  return fetch(objectUrl(path), {
    headers: { ...headers(token), ...extra },
    cache: "no-store",
    signal: options.signal,
  });
}

/** Deletes objects (administrator only; RLS). Returns the paths that could not be removed. */
export async function removeObjects(token: string, paths: string[]): Promise<string[]> {
  if (paths.length === 0) return [];
  const url = `${readPublicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${MEDIA_BUCKET}`;
  try {
    const response = await fetch(url, {
      method: "DELETE",
      headers: { ...headers(token), "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: paths }),
      cache: "no-store",
    });
    if (!response.ok) return paths;
    const removed = (await response.json()) as { name: string }[];
    const gone = new Set(removed.map((object) => object.name));
    return paths.filter((path) => !gone.has(path));
  } catch {
    return paths;
  }
}

/** Lists object names under a folder (administrator only; RLS). */
export async function listObjects(
  token: string,
  folder: "originals" | "derived",
): Promise<{ name: string; bytes: number; createdAt: string | null }[]> {
  const url = `${readPublicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/list/${MEDIA_BUCKET}`;
  const all: { name: string; bytes: number; createdAt: string | null }[] = [];
  for (let offset = 0; ; offset += 1000) {
    const response = await fetch(url, {
      method: "POST",
      headers: { ...headers(token), "Content-Type": "application/json" },
      body: JSON.stringify({
        prefix: `${folder}/`,
        limit: 1000,
        offset,
        sortBy: { column: "name", order: "asc" },
      }),
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Storage list failed");
    const page = (await response.json()) as {
      name: string;
      created_at?: string | null;
      metadata?: { size?: number } | null;
    }[];
    for (const object of page) {
      all.push({
        name: `${folder}/${object.name}`,
        bytes: object.metadata?.size ?? 0,
        createdAt: object.created_at ?? null,
      });
    }
    if (page.length < 1000) return all;
  }
}
