"use server";

import { createHash, randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { mangaImportLimits as L, processingLimits } from "@/config/media";
import { readPublicEnv } from "@/lib/env";
import {
  DATA_IMAGE,
  pageFileProblems,
  styleFileProblems,
  type MangaChild,
  type MangaDoc,
  type PageFile,
} from "@/lib/manga/model";
import { PAGE_RULES, mangaDocSchema, reportItemSchema } from "@/lib/manga/schema";
import { checkImage } from "@/lib/media/image";
import { Limiter } from "@/lib/media/limiter";
import { detectMarkup } from "@/lib/media/markup";
import {
  MEDIA_BUCKET,
  derivedPath,
  downloadObject,
  originalPath,
  removeObjects,
} from "@/lib/media/storage-rest";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { cleanFilename } from "@/features/media/schema";
import {
  LEFTOVER,
  SESSION_ENDED,
  adminSession,
  budgetError,
  storageUsed,
  type Supabase,
} from "@/features/media/server";

/*
 * HTML/SVG manga import (Phase 3 M5 checkpoint 3; plan section 2.2, steps 1 and 6).
 *
 *   1. prepareMangaImport: aal2 administrator, a manga or illustrated chapter, sizes, storage
 *      budget; returns fresh ids for the original, each page file and the stylesheet.
 *   2. The browser uploads the ORIGINAL (unchanged) to `originals/<id>.<html|svg>` and the
 *      converted page and style JSON to `derived/<id>.json`, with the administrator's own
 *      session (Storage RLS). No file passes through a function's request body.
 *   3. finalizeMangaImport: reads everything back and checks it: the original from its bytes,
 *      every page and the stylesheet with the strict allow-list (the security boundary: the
 *      browser's conversion is not trusted), every embedded image fully decoded. Then ONE
 *      insert of all media rows, then the chapter draft (version-checked). Any failure removes
 *      what this import wrote. Nothing is public: the draft is private and page files are
 *      served only once a published chapter lists them.
 */

const limiter = new Limiter(processingLimits.concurrency, processingLimits.queue);
const uuid = z.uuid();
const MIME = { html: "text/html", svg: "image/svg+xml" } as const;

const prepareSchema = z.object({
  workId: uuid,
  sectionId: uuid,
  format: z.enum(["html", "svg"]),
  bytes: z.number().int().positive().max(L.originalMaxBytes),
  pageBytes: z.array(z.number().int().positive().max(L.maxPageFileBytes)).min(1).max(L.maxPages),
  styleBytes: z.number().int().positive().max(L.maxStyleFileBytes),
});

const finalizeSchema = z.object({
  workId: uuid,
  sectionId: uuid,
  expectedVersion: z.number().int().min(1),
  format: z.enum(["html", "svg"]),
  filename: z.string().min(1).max(1000),
  originalId: uuid,
  pageIds: z.array(uuid).min(1).max(L.maxPages),
  styleId: uuid,
  rule: z.enum(PAGE_RULES),
  report: z.array(reportItemSchema).max(200),
});

type Chapter = { title: string; version: number };

async function mangaChapter(
  supabase: Supabase,
  workId: string,
  sectionId: string,
): Promise<Chapter | null> {
  const { data } = await supabase
    .from("work_sections")
    .select("id, deleted_at, works(kind, deleted_at), work_section_drafts(title, version)")
    .eq("id", sectionId)
    .eq("work_id", workId)
    .maybeSingle();
  if (!data || data.deleted_at || !data.works || data.works.deleted_at) return null;
  if (data.works.kind !== "manga" && data.works.kind !== "illustrated") return null;
  if (!data.work_section_drafts) return null;
  return data.work_section_drafts;
}

/* ── 1. Prepare ───────────────────────────────────────────────────────────────────────── */

export type PrepareMangaResult =
  | {
      ok: true;
      originalId: string;
      originalPath: string;
      pages: { id: string; path: string }[];
      style: { id: string; path: string };
      upload: { base: string; apikey: string; token: string };
    }
  | { ok: false; error: string };

export async function prepareMangaImport(input: unknown): Promise<PrepareMangaResult> {
  const session = await adminSession();
  if (!session) return { ok: false, error: SESSION_ENDED };
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "The import is larger than the limits (5 MB file, 500 pages, 2 MB per page).",
    };
  }
  const { workId, sectionId, format, bytes, pageBytes, styleBytes } = parsed.data;
  if (!(await mangaChapter(session.supabase, workId, sectionId))) {
    return {
      ok: false,
      error: "This chapter was not found, is in Trash, or is not a manga chapter.",
    };
  }
  const used = await storageUsed(session.supabase);
  if (used === null) return { ok: false, error: "Storage use could not be checked. Try again." };
  const full = budgetError(used, bytes + styleBytes + pageBytes.reduce((a, b) => a + b, 0));
  if (full) return { ok: false, error: full };

  const env = readPublicEnv();
  const originalId = randomUUID();
  const styleId = randomUUID();
  return {
    ok: true,
    originalId,
    originalPath: originalPath(originalId, format),
    pages: pageBytes.map(() => {
      const id = randomUUID();
      return { id, path: derivedPath(id, "json") };
    }),
    style: { id: styleId, path: derivedPath(styleId, "json") },
    upload: {
      base: `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${MEDIA_BUCKET}/`,
      apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      token: session.token,
    },
  };
}

/* ── 3. Finalize ──────────────────────────────────────────────────────────────────────── */

export type FinalizeMangaResult =
  | { ok: true; pages: number; warnings: number; ms: number }
  | { ok: false; error: string; busy?: boolean };

function embeddedImages(node: MangaChild, out: string[]) {
  if (typeof node === "string") return;
  for (const [name, value] of Object.entries(node.a ?? {})) {
    if ((name === "href" || name === "src") && value.startsWith("data:")) out.push(value);
  }
  for (const child of node.c ?? []) embeddedImages(child, out);
}

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export async function finalizeMangaImport(input: unknown): Promise<FinalizeMangaResult> {
  const session = await adminSession();
  if (!session) return { ok: false, error: SESSION_ENDED };
  const parsed = finalizeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "The import request was not valid." };
  const outcome = await limiter.run(() =>
    processImport(session.supabase, session.token, parsed.data),
  );
  if (outcome.busy) {
    return {
      ok: false,
      busy: true,
      error: "Another import or upload is being processed. Trying again shortly.",
    };
  }
  if (outcome.value.ok) refresh();
  return outcome.value;
}

async function processImport(
  supabase: Supabase,
  token: string,
  input: z.infer<typeof finalizeSchema>,
): Promise<FinalizeMangaResult> {
  const started = performance.now();
  const sourcePath = originalPath(input.originalId, input.format);
  const pagePaths = input.pageIds.map((id) => derivedPath(id, "json"));
  const stylePath = derivedPath(input.styleId, "json");
  const written = [sourcePath, ...pagePaths, stylePath];
  let rowsInserted = false;
  const allIds = [input.originalId, ...input.pageIds, input.styleId];

  const fail = async (error: string): Promise<FinalizeMangaResult> => {
    if (rowsInserted) await supabase.from("media").delete().in("id", allIds);
    const left = await removeObjects(token, written);
    return { ok: false, error: left.length > 0 ? `${error} ${LEFTOVER}` : error };
  };

  try {
    if (
      new Set(input.pageIds).size !== input.pageIds.length ||
      input.pageIds.includes(input.styleId)
    ) {
      return fail("The import request was not valid. Nothing was saved.");
    }
    const chapter = await mangaChapter(supabase, input.workId, input.sectionId);
    if (!chapter)
      return fail("This chapter was not found, is in Trash, or is not a manga chapter.");

    // The original, from its bytes.
    const original = await downloadObject(token, sourcePath);
    if (!original) return fail("The uploaded file was not found. Nothing was saved; try again.");
    if (original.length > L.originalMaxBytes) return fail("The file is larger than 5 MB.");
    const markup = detectMarkup(original);
    if (!markup.ok) return fail(markup.error);
    if (markup.format !== input.format) {
      return fail(
        `The file's contents (${markup.format.toUpperCase()}) do not match its name or type.`,
      );
    }

    // Every page and the stylesheet: the strict allow-list, again (the boundary).
    const rows: TablesInsert<"media">[] = [];
    const docPages: MangaDoc["pages"] = [];
    for (const [index, id] of input.pageIds.entries()) {
      const bytes = await downloadObject(token, pagePaths[index]!);
      if (!bytes) return fail(`Page ${index + 1} was not uploaded. Nothing was saved; try again.`);
      if (bytes.length > L.maxPageFileBytes) return fail(`Page ${index + 1} is larger than 2 MB.`);
      let page: PageFile;
      try {
        page = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as PageFile;
      } catch {
        return fail(`Page ${index + 1} could not be read. Nothing was saved.`);
      }
      const problems = pageFileProblems(page);
      if (problems.length > 0 || page.id !== `p${index + 1}`) {
        return fail(
          `Page ${index + 1} did not pass the safety checks (${problems[0] ?? "page number"}). Nothing was saved.`,
        );
      }
      const images: string[] = [];
      embeddedImages(page.root, images);
      for (const image of images) {
        const match = DATA_IMAGE.exec(image);
        if (!match)
          return fail(`Page ${index + 1} has an image that is not allowed. Nothing was saved.`);
        const check = await checkImage(
          Buffer.from(match[2]!, "base64"),
          `image/${match[1]}` as "image/png" | "image/jpeg" | "image/webp",
        );
        if (!check.ok)
          return fail(`Page ${index + 1}: an embedded image was refused. ${check.error}`);
      }
      docPages.push({ id: page.id, tree: id, w: page.w, h: page.h });
      rows.push({
        id,
        kind: "page_tree",
        role: "page_tree",
        original_id: input.originalId,
        mime: "application/json",
        bytes: bytes.length,
        sha256: sha256(bytes),
        private_path: pagePaths[index]!,
        work_id: input.workId,
        variants: {},
      });
    }
    const styleBytes = await downloadObject(token, stylePath);
    if (!styleBytes) return fail("The stylesheet was not uploaded. Nothing was saved; try again.");
    if (styleBytes.length > L.maxStyleFileBytes) return fail("The stylesheet is larger than 1 MB.");
    let style: unknown;
    try {
      style = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(styleBytes));
    } catch {
      return fail("The stylesheet could not be read. Nothing was saved.");
    }
    const styleProblems = styleFileProblems(style);
    if (styleProblems.length > 0) {
      return fail(
        `The stylesheet did not pass the safety checks (${styleProblems[0]}). Nothing was saved.`,
      );
    }

    const used = await storageUsed(supabase);
    if (used === null) return fail("Storage use could not be checked. Nothing was saved.");
    // The uploaded files are already counted in `used`.
    const full = budgetError(used, 0);
    if (full) return fail(full);

    const filename = cleanFilename(input.filename);
    const originalSha = sha256(original);
    rows.unshift({
      id: input.originalId,
      kind: input.format,
      role: "original",
      mime: MIME[input.format],
      bytes: original.length,
      sha256: originalSha,
      private_path: sourcePath,
      filename,
      work_id: input.workId,
      variants: {},
    });
    rows.push({
      id: input.styleId,
      kind: "page_tree",
      role: "page_tree",
      original_id: input.originalId,
      mime: "application/json",
      bytes: styleBytes.length,
      sha256: sha256(styleBytes),
      private_path: stylePath,
      work_id: input.workId,
      variants: {},
    });
    const { error: insertError } = await supabase
      .from("media")
      .insert(rows, { defaultToNull: false });
    if (insertError) {
      return fail(
        insertError.code === "42501"
          ? SESSION_ENDED
          : "The import could not be recorded. Nothing was saved; try again.",
      );
    }
    rowsInserted = true;

    const doc: MangaDoc = mangaDocSchema.parse({
      type: "manga",
      pages: docPages,
      media: [...input.pageIds, input.styleId],
      style: input.styleId,
      import: {
        original: input.originalId,
        filename,
        sha256: originalSha,
        format: input.format,
        rule: input.rule,
        report: input.report,
        warnings: input.report
          .filter((item) => item.level === "warning")
          .map((item) => item.message),
      },
    });
    const { data: saved, error: saveError } = await supabase.rpc("save_manga_draft", {
      p_section_id: input.sectionId,
      p_expected_version: input.expectedVersion,
      p_title: chapter.title,
      p_manga_doc: doc,
    });
    const result = saved?.[0];
    if (saveError || !result) {
      return fail("The chapter could not be saved. Nothing was saved; try again.");
    }
    if (result.outcome === "conflict") {
      return fail(
        "The chapter changed in another window. Reload the page and import again. Nothing was saved.",
      );
    }
    return {
      ok: true,
      pages: docPages.length,
      warnings: doc.import?.warnings.length ?? 0,
      ms: Math.round(performance.now() - started),
    };
  } catch {
    return fail("The import could not be processed. Nothing was saved; try again.");
  }
}

/* ── Confirmation of the imported appearance (plan requirement 4) ──────────────────────── */

export type ConfirmState = { error?: string; done?: string };

export async function confirmMangaImport(
  _: ConfirmState,
  formData: FormData,
): Promise<ConfirmState> {
  const session = await adminSession();
  if (!session) return { error: SESSION_ENDED };
  const input = z
    .object({ sectionId: uuid, version: z.coerce.number().int().min(1), acknowledge: z.boolean() })
    .safeParse({
      sectionId: formData.get("sectionId"),
      version: formData.get("version"),
      acknowledge: formData.get("acknowledge") === "on",
    });
  if (!input.success) return { error: "The request could not be read." };
  const { error } = await session.supabase.rpc("confirm_manga_import", {
    p_section_id: input.data.sectionId,
    p_expected_version: input.data.version,
    p_acknowledge_warnings: input.data.acknowledge,
  });
  if (error) {
    return {
      error:
        error.code === "22023"
          ? "Review the warnings and tick the box to acknowledge them first."
          : error.code === "PT409"
            ? "The chapter changed since this page was loaded. Reload and review it again."
            : "The confirmation could not be saved. Try again.",
    };
  }
  refresh();
  return { done: "Imported appearance confirmed." };
}
