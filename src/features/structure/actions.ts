"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { cacheTags } from "@/lib/cache-tags";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { slugSchema, titleSchema } from "@/features/works/schema";
import type { ActionState } from "@/features/publishing/actions";

/*
 * Structure of a work (Phase 3 M5, plan 2.4): parts, which part a chapter belongs to, part and
 * chapter covers, and the order of a manga chapter's pages. Every action re-checks the aal2
 * administrator and validates its input with zod; the database checks again (RLS: admin aal2;
 * triggers: a part belongs to the chapter's own work, a cover is an image of this work or a
 * shared image; move_manga_page: version-checked and audited).
 */

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const SESSION_EXPIRED = "Your session has ended. Sign in again.";
const FAILED = "The change could not be made. Nothing was changed; try again.";

async function admin() {
  try {
    return await requireAdmin();
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
}

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};
const id = z.uuid();
const direction = z.coerce.number().pipe(z.union([z.literal(-1), z.literal(1)]));
const optionalId = z
  .string()
  .transform((value) => (value === "" ? null : value))
  .pipe(z.uuid().nullable());

function explain(code: string | undefined): string {
  switch (code) {
    case "42501":
      return SESSION_EXPIRED;
    case "23505":
      return "That web address is already used by another part of this work. Choose another.";
    case "23514":
      return "That image cannot be used here: a cover is an image of this work or a shared image.";
    case "PT409":
      return "The chapter changed since this page was loaded. Reload the page and try again.";
    default:
      return FAILED;
  }
}

/** Expires the work's public pages (structure changes what the work page lists). */
async function expire(supabase: Supabase, workId: string) {
  updateTag(cacheTags.work(workId));
  const { data } = await supabase.from("works").select("slug").eq("id", workId).maybeSingle();
  if (data?.slug) updateTag(cacheTags.workSlug(data.slug));
}

/* ── Parts ──────────────────────────────────────────────────────────────────────────── */

export async function createPart(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const input = z.object({ workId: id, title: titleSchema, slug: slugSchema }).safeParse({
    workId: text(formData, "workId"),
    title: text(formData, "title"),
    slug: text(formData, "slug"),
  });
  if (!input.success) return { error: input.error.issues[0]?.message ?? FAILED };
  const supabase = await createSupabaseServerClient();
  const { data: last } = await supabase
    .from("work_parts")
    .select("position")
    .eq("work_id", input.data.workId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("work_parts").insert({
    work_id: input.data.workId,
    title: input.data.title,
    slug: input.data.slug,
    position: (last?.position ?? 0) + 1,
  });
  if (error) return { error: explain(error.code) };
  await expire(supabase, input.data.workId);
  refresh();
  return { done: "Part added." };
}

export async function updatePart(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const input = z
    .object({ workId: id, partId: id, title: titleSchema, slug: slugSchema, cover: optionalId })
    .safeParse({
      workId: text(formData, "workId"),
      partId: text(formData, "partId"),
      title: text(formData, "title"),
      slug: text(formData, "slug"),
      cover: text(formData, "cover") ?? "",
    });
  if (!input.success) return { error: input.error.issues[0]?.message ?? FAILED };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_parts")
    .update({ title: input.data.title, slug: input.data.slug, cover_media_id: input.data.cover })
    .eq("id", input.data.partId)
    .eq("work_id", input.data.workId)
    .select("id");
  if (error) return { error: explain(error.code) };
  if (!data?.length) return { error: "This part no longer exists." };
  await expire(supabase, input.data.workId);
  refresh();
  return { done: "Part saved." };
}

export async function deletePart(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const input = z
    .object({ workId: id, partId: id })
    .safeParse({ workId: text(formData, "workId"), partId: text(formData, "partId") });
  if (!input.success) return { error: FAILED };
  const supabase = await createSupabaseServerClient();
  // Its chapters are kept; they simply no longer belong to a part (foreign key: set null).
  const { error } = await supabase
    .from("work_parts")
    .delete()
    .eq("id", input.data.partId)
    .eq("work_id", input.data.workId);
  if (error) return { error: explain(error.code) };
  await expire(supabase, input.data.workId);
  refresh();
  return { done: "Part removed. Its chapters are kept." };
}

/** Swaps a part with its neighbour. */
export async function movePart(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const input = z.object({ workId: id, partId: id, direction }).safeParse({
    workId: text(formData, "workId"),
    partId: text(formData, "partId"),
    direction: text(formData, "direction"),
  });
  if (!input.success) return { error: FAILED };
  const supabase = await createSupabaseServerClient();
  const { data: parts, error } = await supabase
    .from("work_parts")
    .select("id, work_id, position, slug, title, cover_media_id")
    .eq("work_id", input.data.workId)
    .order("position", { ascending: true });
  if (error || !parts) return { error: explain(error?.code) };
  const at = parts.findIndex((part) => part.id === input.data.partId);
  if (at < 0) return { error: "This part no longer exists." };
  const other = parts[at + input.data.direction];
  if (!other) {
    return {
      moved: false,
      done: `The part is already ${input.data.direction < 0 ? "first" : "last"}.`,
    };
  }
  const part = parts[at]!;
  // Positions are unique per work and only position, slug, title and cover may be updated
  // (Tier 1), so the swap goes through a free position: three updates, each valid alone. If a
  // step fails, the part is put back where it was.
  const free = Math.max(...parts.map((p) => p.position)) + 1;
  const place = (partId: string, position: number) =>
    supabase.from("work_parts").update({ position }).eq("id", partId).eq("work_id", part.work_id);
  const first = await place(part.id, free);
  if (first.error) return { error: explain(first.error.code) };
  const second = await place(other.id, part.position);
  if (second.error) {
    await place(part.id, part.position);
    return { error: explain(second.error.code) };
  }
  const third = await place(part.id, other.position);
  if (third.error) return { error: explain(third.error.code) };
  await expire(supabase, input.data.workId);
  refresh();
  return { moved: true, done: input.data.direction < 0 ? "Part moved up." : "Part moved down." };
}

/* ── Chapters: part and cover ───────────────────────────────────────────────────────── */

export async function setChapterDetails(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const input = z
    .object({ workId: id, sectionId: id, part: optionalId, cover: optionalId })
    .safeParse({
      workId: text(formData, "workId"),
      sectionId: text(formData, "sectionId"),
      part: text(formData, "part") ?? "",
      cover: text(formData, "cover") ?? "",
    });
  if (!input.success) return { error: FAILED };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_sections")
    .update({ part_id: input.data.part, cover_media_id: input.data.cover })
    .eq("id", input.data.sectionId)
    .eq("work_id", input.data.workId)
    .select("id");
  if (error) return { error: explain(error.code) };
  if (!data?.length) return { error: "This chapter no longer exists." };
  await expire(supabase, input.data.workId);
  refresh();
  return { done: "Chapter details saved." };
}

/* ── Manga pages ────────────────────────────────────────────────────────────────────── */

export async function moveMangaPage(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const input = z
    .object({
      sectionId: id,
      pageId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
      direction,
      version: z.coerce.number().int().min(1),
    })
    .safeParse({
      sectionId: text(formData, "sectionId"),
      pageId: text(formData, "pageId"),
      direction: text(formData, "direction"),
      version: text(formData, "version"),
    });
  if (!input.success) return { error: FAILED };
  const supabase = await createSupabaseServerClient();
  const { data: moved, error } = await supabase.rpc("move_manga_page", {
    p_section_id: input.data.sectionId,
    p_page_id: input.data.pageId,
    p_direction: input.data.direction,
    p_expected_version: input.data.version,
  });
  if (error) return { error: explain(error.code) };
  refresh();
  return {
    moved: Boolean(moved),
    done: moved
      ? input.data.direction < 0
        ? "Page moved up."
        : "Page moved down."
      : `The page is already ${input.data.direction < 0 ? "first" : "last"}.`,
  };
}
