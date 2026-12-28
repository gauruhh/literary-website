import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaLimits } from "@/config/media";
import { detectFileType } from "@/lib/media/detect";
import { makeSupportPicture } from "@/lib/media/image";
import { Limiter } from "@/lib/media/limiter";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;
type Picture = { bytes: Buffer; width: number; height: number };

const BUCKET = "support";
// Decoding pictures is heavy: one request at a time, a few waiting.
const limiter = new Limiter(1, 5);

/**
 * The pictures of a form, drawn anew: what is stored is never what was sent (migration 25). The
 * type comes from the file's own bytes; its name and declared type are ignored. Null: at least one
 * of them cannot be used.
 */
export async function readPictures(form: FormData): Promise<Picture[] | null | "busy"> {
  // An empty file field sends one empty file.
  const files = form
    .getAll("pictures")
    .filter((value): value is File => typeof value !== "string" && value.size > 0);
  if (files.length === 0) return [];
  const { maxFiles, maxBytes } = mediaLimits.support;
  if (files.length > maxFiles || files.some((file) => file.size > maxBytes)) return null;
  const done = await limiter.run(async () => {
    const pictures: Picture[] = [];
    for (const file of files) {
      const bytes = Buffer.from(await file.arrayBuffer());
      const type = detectFileType(bytes);
      const picture = type.ok ? await makeSupportPicture(bytes, type.mime) : null;
      if (!picture?.ok) return null;
      pictures.push(picture);
    }
    return pictures;
  });
  return done.busy ? "busy" : done.value;
}

export const announce = (pictures: Picture[]) =>
  pictures.map(({ bytes, width, height }) => ({ bytes: bytes.byteLength, width, height }));

/** Stores the pictures under the names the database gave; whether all of them arrived. */
export async function storePictures(
  client: Client,
  places: { id: string; path: string }[],
  pictures: Picture[],
): Promise<boolean> {
  let all = places.length === pictures.length;
  for (const [index, { id, path }] of places.entries()) {
    const picture = pictures[index];
    if (!picture) break;
    const { error } = await client.storage
      .from(BUCKET)
      .upload(path, picture.bytes, { contentType: "image/webp", cacheControl: "no-cache" });
    const stored = error ? { error } : await client.rpc("support_file_stored", { p_id: id });
    if (stored.error) all = false;
  }
  return all;
}

/** One picture for whoever may see its request; the database decides and gives the ticket. */
export async function openPicture(client: Client, id: string, key?: string): Promise<Blob | null> {
  const { data: path } = await client.rpc("support_file", { p_id: id, p_key: key });
  if (!path) return null;
  const { data } = await client.storage.from(BUCKET).download(path, {}, { cache: "no-store" });
  return data;
}

/** Deletes the files whose request is gone. Null: that could not be asked. */
export async function clearFiles(site: Client): Promise<number | null> {
  const { data: paths, error } = await site.rpc("claim_removals", { p_limit: 50 });
  if (error) return null;
  if (paths.length > 0) await site.storage.from(BUCKET).remove(paths);
  const { data } = await site.rpc("finish_removals");
  return data;
}
