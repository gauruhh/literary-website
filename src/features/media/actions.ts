"use server";

import { randomUUID } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { acceptedOriginals, processingLimits, storageBudget } from "@/config/media";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { cacheTags } from "@/lib/cache-tags";
import { readPublicEnv } from "@/lib/env";
import { detectFileType } from "@/lib/media/detect";
import { checkImage, deriveImages, sha256Hex } from "@/lib/media/image";
import { Limiter } from "@/lib/media/limiter";
import { inspectPdfIsolated } from "@/lib/media/pdf/inspect";
import {
  MEDIA_BUCKET,
  derivedPath,
  downloadObject,
  originalPath,
  removeObjects,
  uploadObject,
} from "@/lib/media/storage-rest";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  NOT_ACCEPTED,
  PDF_REFUSALS,
  altTextSchema,
  attachSchema,
  claimedType,
  cleanFilename,
  finalizeUploadSchema,
  formatBytes,
  prepareUploadSchema,
  sizeLimitError,
} from "./schema";

/*
 * Admin media actions (Phase 3 M5 checkpoint 2). Upload in three steps, so no file ever
 * passes through a function's request body (Vercel: 4.5 MB) and nothing is usable before it
 * has been fully checked:
 *
 *   1. prepareMediaUpload: checks the administrator, the type, the size and the storage budget;
 *      returns a fresh id and the private path `originals/<id>.<ext>`.
 *   2. The browser uploads the original straight to the private bucket with the
 *      administrator's own session (Storage RLS: aal2 administrator, exact path shape).
 *   3. finalizeMediaUpload: reads the original back, identifies it from its bytes, decodes or
 *      parses it completely, makes the derived files, writes them, and only then inserts all
 *      media rows in ONE statement (all or nothing).
 *
 * Failure at any point removes every object this upload wrote, so there is never a row
 * without its files, and a file without a row is never readable by visitors (Storage serves
 * only derived files whose row is in public use). If a removal itself fails, the file stays
 * private and appears in the read-only "files without a record" report.
 */

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const SESSION_ENDED = "Your session has ended. Sign in again, then upload the file again.";
const LEFTOVER =
  "Some uploaded files could not be removed. They are private and listed under “Files without a record”.";

// Per server instance: uploads are processed one at a time, two more may wait.
const limiter = new Limiter(processingLimits.concurrency, processingLimits.queue);

async function adminSession(): Promise<{ supabase: Supabase; token: string } | null> {
  try {
    await requireAdmin(); // verified claims at aal2 AND the database role
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
  const supabase = await createSupabaseServerClient();
  // The token is only forwarded to Storage, which verifies it itself; nothing here trusts it.
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { supabase, token } : null;
}

/** Bytes used in Storage across all buckets (the plan's quota counts them all). */
async function storageUsed(supabase: Supabase): Promise<number | null> {
  const { data, error } = await supabase.rpc("media_storage_usage");
  if (error || !data) return null;
  return data.reduce((sum, row) => sum + Number(row.bytes), 0);
}

function budgetError(used: number, adding: number): string | null {
  if (used + adding <= storageBudget.maxBytes) return null;
  return `Not enough storage left: ${formatBytes(used)} of ${formatBytes(storageBudget.maxBytes)} is used, and this upload needs about ${formatBytes(adding)}.`;
}

/* ── 1. Prepare ───────────────────────────────────────────────────────────────────────── */

export type PrepareResult =
  | {
      ok: true;
      id: string;
      ext: string;
      contentType: string;
      /**
       * Where and how the browser sends the original: the Storage URL of the private path, the
       * publishable key, and the administrator's OWN access token (already held by their
       * browser in the session cookie). Returned here so the browser bundle needs neither
       * supabase-js nor the environment module.
       */
      upload: { url: string; apikey: string; token: string };
    }
  | { ok: false; error: string };

export async function prepareMediaUpload(input: unknown): Promise<PrepareResult> {
  const session = await adminSession();
  if (!session) return { ok: false, error: SESSION_ENDED };
  const parsed = prepareUploadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "The upload request was not valid." };
  const { filename, type, bytes, workId } = parsed.data;

  const mime = claimedType(filename, type);
  if (!mime) return { ok: false, error: NOT_ACCEPTED };
  const { kind, ext } = acceptedOriginals[mime];
  const tooBig = sizeLimitError(kind, bytes);
  if (tooBig) return { ok: false, error: tooBig };
  if (kind === "pdf" && !workId) {
    return { ok: false, error: "A PDF belongs to a work. Choose the work first." };
  }
  if (workId) {
    const { data } = await session.supabase
      .from("works")
      .select("id")
      .eq("id", workId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!data) return { ok: false, error: "That work was not found (or is in Trash)." };
  }
  const used = await storageUsed(session.supabase);
  if (used === null) return { ok: false, error: "Storage use could not be checked. Try again." };
  const full = budgetError(used, bytes * (1 + storageBudget.derivedEstimate));
  if (full) return { ok: false, error: full };

  const id = randomUUID();
  const env = readPublicEnv();
  return {
    ok: true,
    id,
    ext,
    contentType: mime,
    upload: {
      url: `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${MEDIA_BUCKET}/${originalPath(id, ext)}`,
      apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      token: session.token,
    },
  };
}

/* ── 3. Finalize ──────────────────────────────────────────────────────────────────────── */

export type FinalizeResult =
  | { ok: true; id: string; summary: string; ms: number }
  | { ok: false; error: string; busy?: boolean };

type Derived = { path: string; bytes: Uint8Array; mime: string };

export async function finalizeMediaUpload(input: unknown): Promise<FinalizeResult> {
  const session = await adminSession();
  if (!session) return { ok: false, error: SESSION_ENDED };
  const parsed = finalizeUploadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "The upload request was not valid." };

  const outcome = await limiter.run(() =>
    processUpload(session.supabase, session.token, parsed.data),
  );
  if (outcome.busy) {
    return {
      ok: false,
      busy: true,
      error: "Other uploads are being processed. This one will be tried again in a moment.",
    };
  }
  if (outcome.value.ok) refresh();
  return outcome.value;
}

async function processUpload(
  supabase: Supabase,
  token: string,
  input: { id: string; ext: string; filename: string; workId: string | null },
): Promise<FinalizeResult> {
  const started = performance.now();
  const sourcePath = originalPath(input.id, input.ext);
  const written: string[] = [sourcePath];

  const fail = async (message: string): Promise<FinalizeResult> => {
    const left = await removeObjects(token, written);
    return { ok: false, error: left.length > 0 ? `${message} ${LEFTOVER}` : message };
  };

  try {
    const original = await downloadObject(token, sourcePath);
    if (!original) {
      return { ok: false, error: "The uploaded file was not found. Upload it again." };
    }

    // What the file really is, from its bytes; the name and declared type are not trusted.
    const detected = detectFileType(original);
    if (!detected.ok) {
      const what =
        detected.looksLike === "unknown"
          ? ""
          : ` It looks like ${detected.looksLike.toUpperCase()}.`;
      return fail(`${NOT_ACCEPTED}${what}`);
    }
    const { kind, ext } = acceptedOriginals[detected.mime];
    if (ext !== input.ext) {
      return fail(`The file's contents (${ext.toUpperCase()}) do not match its name or type.`);
    }
    const tooBig = sizeLimitError(kind, original.length);
    if (tooBig) return fail(tooBig);
    if (kind === "pdf" && !input.workId)
      return fail("A PDF belongs to a work. Choose the work first.");

    const sha256 = sha256Hex(original);
    const filename = cleanFilename(input.filename);
    const rows: TablesInsert<"media">[] = [];
    const derived: Derived[] = [];

    if (kind === "image") {
      const check = await checkImage(original, detected.mime);
      if (!check.ok) return fail(check.error);
      const images = await deriveImages(original, check.width);
      const variants = images.map((image) => ({ id: randomUUID(), ...image }));
      rows.push({
        id: input.id,
        kind: "image",
        role: "original",
        mime: detected.mime,
        bytes: original.length,
        width: check.width,
        height: check.height,
        sha256,
        private_path: sourcePath,
        filename,
        work_id: input.workId,
        variants: { webp: variants.map(({ id, width, height }) => ({ id, width, height })) },
      });
      for (const variant of variants) {
        const path = derivedPath(variant.id, "webp");
        derived.push({ path, bytes: variant.bytes, mime: "image/webp" });
        rows.push({
          id: variant.id,
          kind: "image",
          role: "variant",
          original_id: input.id,
          mime: "image/webp",
          bytes: variant.bytes.length,
          width: variant.width,
          height: variant.height,
          sha256: variant.sha256,
          private_path: path,
          work_id: input.workId,
          variants: {},
        });
      }
    } else {
      const inspection = await inspectPdfIsolated(original);
      if (!inspection.ok) return fail(PDF_REFUSALS[inspection.reason]);
      // The served copy is a byte-for-byte copy of the CHECKED original. It is not sanitised:
      // it exists so that originals are never served (Storage serves only derived files).
      const copyId = randomUUID();
      const path = derivedPath(copyId, "pdf");
      derived.push({ path, bytes: original, mime: "application/pdf" });
      rows.push({
        id: input.id,
        kind: "pdf",
        role: "original",
        mime: "application/pdf",
        bytes: original.length,
        pages: inspection.pages,
        sha256,
        private_path: sourcePath,
        filename,
        work_id: input.workId,
        variants: { pdf: { id: copyId }, links: inspection.links },
      });
      rows.push({
        id: copyId,
        kind: "pdf",
        role: "variant",
        original_id: input.id,
        mime: "application/pdf",
        bytes: original.length,
        pages: inspection.pages,
        sha256,
        private_path: path,
        work_id: input.workId,
        variants: {},
      });
    }

    // The budget again, now that the derived sizes are known (the original is already counted).
    const used = await storageUsed(supabase);
    if (used === null) return fail("Storage use could not be checked. Nothing was saved.");
    const full = budgetError(
      used,
      derived.reduce((sum, file) => sum + file.bytes.length, 0),
    );
    if (full) return fail(full);

    for (const file of derived) {
      written.push(file.path);
      if (!(await uploadObject(token, file.path, file.bytes, file.mime))) {
        return fail("The derived files could not be saved. Nothing was saved; try again.");
      }
    }

    // All rows in one statement: either the original and every derived file exist, or none.
    // defaultToNull: false, so a column that only some rows set takes its default in the others
    // (PostgREST would otherwise send NULL, e.g. for the NOT NULL `variants`).
    const { error } = await supabase.from("media").insert(rows, { defaultToNull: false });
    if (error) {
      return fail(
        error.code === "42501"
          ? SESSION_ENDED
          : "The file could not be recorded. Nothing was saved; try again.",
      );
    }

    const ms = Math.round(performance.now() - started);
    const total = derived.reduce((sum, file) => sum + file.bytes.length, 0);
    const seconds = `${(ms / 1000).toFixed(1)} s`;
    const summary =
      kind === "image"
        ? `Saved: ${rows.length - 1} image size${rows.length === 2 ? "" : "s"} (${formatBytes(total)}) in ${seconds}.`
        : `Saved: PDF with ${rows[0]?.pages} page${rows[0]?.pages === 1 ? "" : "s"} in ${seconds}.`;
    return { ok: true, id: input.id, summary, ms };
  } catch {
    return fail("The file could not be processed. Nothing was saved; try again.");
  }
}

/* ── Alternative text, covers, PDFs ───────────────────────────────────────────────────── */

export type MediaActionState = { error?: string; done?: string };

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * Saves the alternative text on the original and on every derived image (readers can see
 * derived rows only, so the text must be on them too).
 */
export async function saveAltText(
  _state: MediaActionState,
  formData: FormData,
): Promise<MediaActionState> {
  const session = await adminSession();
  if (!session) return { error: SESSION_ENDED };
  const parsed = altTextSchema.safeParse({
    id: field(formData, "id"),
    altNe: field(formData, "altNe"),
    altEn: field(formData, "altEn"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "The alternative text was not valid." };
  }
  const { supabase } = session;
  const { data: original } = await supabase
    .from("media")
    .select("id, role, variants")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!original || original.role !== "original") return { error: "That file was not found." };
  const variants = (original.variants as { webp?: { id: string }[] } | null)?.webp ?? [];
  const ids = [original.id, ...variants.map((variant) => variant.id)];
  const { error } = await supabase
    .from("media")
    .update({ alt_text_ne: parsed.data.altNe, alt_text_en: parsed.data.altEn })
    .in("id", ids);
  if (error) return { error: "The alternative text could not be saved. Try again." };
  refresh();
  return { done: "Alternative text saved." };
}

/**
 * Sets or clears a work's cover image or PDF. The database checks that the file is an
 * original of the right kind belonging to this work (or a shared image).
 */
export async function setWorkMedia(
  _state: MediaActionState,
  formData: FormData,
): Promise<MediaActionState> {
  const session = await adminSession();
  if (!session) return { error: SESSION_ENDED };
  const parsed = attachSchema.safeParse({
    workId: field(formData, "workId"),
    slot: field(formData, "slot"),
    mediaId: field(formData, "mediaId"),
  });
  if (!parsed.success) return { error: "The request was not valid." };
  const { workId, slot, mediaId } = parsed.data;
  const change = slot === "cover" ? { cover_media_id: mediaId } : { pdf_media_id: mediaId };
  const { data, error } = await session.supabase
    .from("works")
    .update(change)
    .eq("id", workId)
    .select("slug")
    .maybeSingle();
  if (error) {
    return {
      error:
        error.code === "23514"
          ? slot === "cover"
            ? "A cover must be an image of this work or a shared image."
            : "The PDF must be a PDF of this work."
          : "The change could not be saved. Try again.",
    };
  }
  if (!data) return { error: "That work was not found." };
  updateTag(cacheTags.work(workId));
  updateTag(cacheTags.workSlug(data.slug));
  refresh();
  const what = slot === "cover" ? "Cover" : "PDF";
  return { done: mediaId ? `${what} set.` : `${what} removed.` };
}
