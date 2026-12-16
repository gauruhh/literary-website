"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { cacheTags } from "@/lib/cache-tags";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { slugSchema, titleSchema } from "@/features/works/schema";
import type { ActionState } from "@/features/publishing/actions";
import { completionChoiceSchema } from "@/features/completion/completion";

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
  updateTag(cacheTags.catalogue);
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
  // create_part places the part last in one transaction (M6: positions are not writable).
  const { error } = await supabase.rpc("create_part", {
    p_work_id: input.data.workId,
    p_slug: input.data.slug,
    p_title: input.data.title,
    p_cover_media_id: null as unknown as string,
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
  // Both ids come from the browser: refuse a part of another work before moving anything.
  const { data: part } = await supabase
    .from("work_parts")
    .select("id")
    .eq("id", input.data.partId)
    .eq("work_id", input.data.workId)
    .maybeSingle();
  if (!part) return { error: "This part no longer exists." };
  // OI-36: one database transaction swaps the two parts and audits the move.
  const { data: moved, error } = await supabase.rpc("move_part", {
    p_part_id: input.data.partId,
    p_direction: input.data.direction,
  });
  if (error) {
    return { error: error.code === "P0002" ? "This part no longer exists." : explain(error.code) };
  }
  if (!moved) {
    return {
      moved: false,
      done: `The part is already ${input.data.direction < 0 ? "first" : "last"}.`,
    };
  }
  await expire(supabase, input.data.workId);
  refresh();
  return { moved: true, done: input.data.direction < 0 ? "Part moved up." : "Part moved down." };
}

/* ── Work: reading direction (M6, decision M6-2) ─────────────────────────────────────── */

/** Sets the direction a manga or illustrated work opens in; a reader's own choice still wins. */
export async function setReadingDirection(
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const input = z
    .object({ workId: id, direction: z.enum(["ltr", "rtl"]) })
    .safeParse({ workId: text(formData, "workId"), direction: text(formData, "direction") });
  if (!input.success) return { error: FAILED };
  const supabase = await createSupabaseServerClient();
  const { data: slug, error } = await supabase.rpc("set_work_reading_direction", {
    p_work_id: input.data.workId,
    p_direction: input.data.direction,
  });
  if (error?.code === "P0002") return { error: "This work no longer exists." };
  if (error || !slug) return { error: explain(error?.code) };
  updateTag(cacheTags.work(input.data.workId));
  updateTag(cacheTags.workSlug(slug));
  refresh();
  return { done: "Reading direction saved." };
}

/* ── Work: completion status (Phase 7 P7-5, D5; migration 18) ─────────────────────────── */

/**
 * Marks a story, manga or illustrated work ongoing or complete, or clears the status. Never
 * set automatically (Q5). Before migration 18 is applied the database has no such function,
 * and the change is refused without touching anything.
 */
export async function setWorkCompletion(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await admin())) return { error: SESSION_EXPIRED };
  const input = z
    .object({ workId: id, state: completionChoiceSchema })
    .safeParse({ workId: text(formData, "workId"), state: text(formData, "state") });
  if (!input.success) return { error: FAILED };
  const supabase = await createSupabaseServerClient();
  const { data: slug, error } = await supabase.rpc("set_work_completion", {
    p_work_id: input.data.workId,
    p_state: input.data.state,
  });
  if (error?.code === "P0002") return { error: "This work no longer exists." };
  if (error?.code === "PGRST202") {
    return { error: "The completion status is available once migration 18 is applied." };
  }
  if (error || !slug) return { error: explain(error?.code) };
  // The status shows on the work's pages and, through the catalogue, on its cards.
  updateTag(cacheTags.work(input.data.workId));
  updateTag(cacheTags.workSlug(slug));
  updateTag(cacheTags.catalogue);
  refresh();
  return { done: "Completion status saved." };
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
  // Through set_chapter_details (M6, OI-33): validated and audited in the database.
  const { error } = await supabase.rpc("set_chapter_details", {
    p_work_id: input.data.workId,
    p_section_id: input.data.sectionId,
    p_part_id: input.data.part as string,
    p_cover_media_id: input.data.cover as string,
  });
  if (error?.code === "P0002") return { error: "This chapter no longer exists." };
  if (error) return { error: explain(error.code) };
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
