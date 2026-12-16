"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { FIGURE_PUBLISH_REFUSAL } from "./figure-refusals";
import { AuthorizationError, requireAdmin } from "@/lib/auth/session";
import { cacheTags } from "@/lib/cache-tags";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LANGS, slugSchema, titleSchema } from "@/features/works/schema";

/*
 * Publishing, chapters, Trash and collections (Phase 3 M4). Each action re-checks the
 * administrator (aal2 claims + database role) and validates its input with zod; the database
 * function it calls checks again (aal2 admin, RLS) and does the whole change in one
 * transaction. Errors are plain sentences: database details never reach the browser.
 *
 * After a change, exactly the affected public pages are expired (src/lib/cache-tags.ts) and
 * the admin page is refreshed.
 */

/** `moved` is set by the ordering actions: false when the item was already at that end. */
export type ActionState = { error?: string; done?: string; moved?: boolean };

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const SESSION_EXPIRED = "Your session has ended. Sign in again.";

async function adminOrNull() {
  try {
    return await requireAdmin();
  } catch (error) {
    if (error instanceof AuthorizationError) return null;
    throw error;
  }
}

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

const id = z.uuid();
const version = z.coerce.number().int().min(1).max(2_147_483_647);
const direction = z.coerce.number().pipe(z.union([z.literal(-1), z.literal(1)]));

/** Database error codes → what the author is told (migration 9). */
/** The database's own explanations for refusing to publish a manga chapter (migration 10). */
const MANGA_PUBLISH_REFUSALS = new Set([
  "There are no pages to publish.",
  "Confirm the imported pages of this version before publishing.",
  "Review and acknowledge the import warnings first.",
  "Some pages use files that are not ready to be shown.",
]);

function explain(code: string | undefined, notFound: string, message?: string): string {
  if (code === "22023" && message && MANGA_PUBLISH_REFUSALS.has(message)) return message;
  if (code === "22023" && message && FIGURE_PUBLISH_REFUSAL.test(message)) return message;
  switch (code) {
    case "42501":
      return SESSION_EXPIRED;
    case "P0002":
      return notFound;
    case "PT409":
      return "The draft changed after this preview, so nothing was published. Open the preview again to see the current text, then publish.";
    case "22023":
      return "There is nothing to publish yet: add text or an image.";
    case "23505":
      return "That web address is already used here. Choose another.";
    default:
      return "The change could not be made. Nothing was changed; try again.";
  }
}

/** Expires a work's public pages and every collection page that lists it. */
async function expireWork(supabase: Supabase, workId: string, slug?: string) {
  updateTag(cacheTags.catalogue);
  updateTag(cacheTags.work(workId));
  if (slug) updateTag(cacheTags.workSlug(slug));
  const { data } = await supabase
    .from("collection_items")
    .select("collection_id")
    .eq("work_id", workId);
  for (const row of data ?? []) updateTag(cacheTags.collection(row.collection_id));
}

/** True when the chapter belongs to the work (both ids come from the browser). Checked before
 * a write, so a mismatched form changes nothing instead of changing another work's chapter. */
async function chapterOf(supabase: Supabase, sectionId: string, workId: string) {
  const { data } = await supabase
    .from("work_sections")
    .select("id")
    .eq("id", sectionId)
    .eq("work_id", workId)
    .maybeSingle();
  return Boolean(data);
}

async function workSlug(supabase: Supabase, workId: string) {
  const { data } = await supabase.from("works").select("slug").eq("id", workId).maybeSingle();
  return data?.slug;
}

/* ── Works ──────────────────────────────────────────────────────────────────────────── */

/** Publishes exactly the draft version that was previewed (from the preview page). */
export async function publishWork(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z
    .object({ workId: id, version })
    .safeParse({ workId: field(formData, "workId"), version: field(formData, "version") });
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("publish_work", {
    p_work_id: input.data.workId,
    p_expected_version: input.data.version,
  });
  if (error || !data) {
    return {
      error: explain(error?.code, "This work no longer exists or is in Trash.", error?.message),
    };
  }
  await expireWork(supabase, data.id, data.slug);
  redirect(`/admin/works/${data.id}?published=1`);
}

export async function unpublishWork(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const workId = id.safeParse(field(formData, "workId"));
  if (!workId.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("unpublish_work", { p_work_id: workId.data });
  if (error || !data) return { error: explain(error?.code, "This work no longer exists.") };
  await expireWork(supabase, data.id, data.slug);
  refresh();
  return { done: "Unpublished. Readers no longer see this work; the published text is kept." };
}

export async function trashWork(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const workId = id.safeParse(field(formData, "workId"));
  if (!workId.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("trash_work", { p_work_id: workId.data });
  if (error || !data) {
    return { error: explain(error?.code, "This work no longer exists or is already in Trash.") };
  }
  await expireWork(supabase, data.id, data.slug);
  redirect("/admin/trash");
}

export async function restoreWork(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const workId = id.safeParse(field(formData, "workId"));
  if (!workId.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("restore_work", { p_work_id: workId.data });
  if (error || !data) return { error: explain(error?.code, "This work is no longer in Trash.") };
  await expireWork(supabase, data.id, data.slug);
  refresh();
  return { done: "Restored as a draft. Publish it again when you are ready." };
}

/** Permanent deletion: only from Trash, and only with the work's web address typed again. */
export async function purgeWork(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z
    .object({ workId: id, confirm: z.string().trim().max(120) })
    .safeParse({ workId: field(formData, "workId"), confirm: field(formData, "confirm") });
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const slug = await workSlug(supabase, input.data.workId);
  if (!slug || input.data.confirm !== slug) {
    return { error: "Type the work's web address exactly to delete it permanently." };
  }
  // Collections listing the work, looked up before the entries disappear with it.
  const { data: listed } = await supabase
    .from("collection_items")
    .select("collection_id")
    .eq("work_id", input.data.workId);
  const { error } = await supabase.rpc("purge_work", {
    p_work_id: input.data.workId,
    p_confirm_slug: input.data.confirm,
  });
  if (error) return { error: explain(error.code, "This work is not in Trash.") };
  updateTag(cacheTags.catalogue);
  updateTag(cacheTags.work(input.data.workId));
  updateTag(cacheTags.workSlug(slug));
  for (const row of listed ?? []) updateTag(cacheTags.collection(row.collection_id));
  refresh();
  return { done: "Deleted permanently." };
}

/* ── Chapters ───────────────────────────────────────────────────────────────────────── */

export async function createChapter(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z.object({ workId: id, title: titleSchema, slug: slugSchema }).safeParse({
    workId: field(formData, "workId"),
    title: field(formData, "title"),
    slug: field(formData, "slug"),
  });
  if (!input.success) {
    return { error: input.error.issues[0]?.message ?? "The chapter could not be read." };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_section", {
    p_work_id: input.data.workId,
    p_title: input.data.title,
    p_slug: input.data.slug,
  });
  if (error || !data) {
    return {
      error:
        error?.code === "23505"
          ? "Another chapter of this work already uses that web address."
          : explain(error?.code, "This work no longer exists or is in Trash."),
    };
  }
  redirect(`/admin/works/${input.data.workId}/chapters/${data}`);
}

export async function publishChapter(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z.object({ workId: id, sectionId: id, version }).safeParse({
    workId: field(formData, "workId"),
    sectionId: field(formData, "sectionId"),
    version: field(formData, "version"),
  });
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  if (!(await chapterOf(supabase, input.data.sectionId, input.data.workId))) {
    return { error: "This chapter no longer exists or is in Trash." };
  }
  const { data, error } = await supabase.rpc("publish_section", {
    p_section_id: input.data.sectionId,
    p_expected_version: input.data.version,
  });
  if (error || !data) {
    return {
      error: explain(error?.code, "This chapter no longer exists or is in Trash.", error?.message),
    };
  }
  await expireWork(supabase, data.work_id, await workSlug(supabase, data.work_id));
  redirect(`/admin/works/${data.work_id}/chapters/${data.id}?published=1`);
}

const chapterRef = (formData: FormData) =>
  z
    .object({ workId: id, sectionId: id })
    .safeParse({ workId: field(formData, "workId"), sectionId: field(formData, "sectionId") });

export async function unpublishChapter(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = chapterRef(formData);
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("unpublish_section", {
    p_section_id: input.data.sectionId,
  });
  if (error || !data) return { error: explain(error?.code, "This chapter no longer exists.") };
  await expireWork(supabase, data.work_id, await workSlug(supabase, data.work_id));
  refresh();
  return { done: "Chapter unpublished." };
}

export async function moveChapter(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z.object({ workId: id, sectionId: id, direction }).safeParse({
    workId: field(formData, "workId"),
    sectionId: field(formData, "sectionId"),
    direction: field(formData, "direction"),
  });
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  if (!(await chapterOf(supabase, input.data.sectionId, input.data.workId))) {
    return { error: "This chapter no longer exists or is in Trash." };
  }
  const { data: moved, error } = await supabase.rpc("move_section", {
    p_section_id: input.data.sectionId,
    p_direction: input.data.direction,
  });
  if (error) return { error: explain(error.code, "This chapter no longer exists or is in Trash.") };
  if (moved)
    await expireWork(supabase, input.data.workId, await workSlug(supabase, input.data.workId));
  refresh();
  return {
    moved: Boolean(moved),
    done: moved
      ? input.data.direction < 0
        ? "Chapter moved up."
        : "Chapter moved down."
      : `The chapter is already ${input.data.direction < 0 ? "first" : "last"}.`,
  };
}

export async function trashChapter(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = chapterRef(formData);
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("trash_section", {
    p_section_id: input.data.sectionId,
  });
  if (error || !data) {
    return { error: explain(error?.code, "This chapter no longer exists or is already in Trash.") };
  }
  await expireWork(supabase, data.work_id, await workSlug(supabase, data.work_id));
  redirect(`/admin/works/${data.work_id}?chapterTrashed=1`);
}

export async function restoreChapter(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = chapterRef(formData);
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("restore_section", {
    p_section_id: input.data.sectionId,
  });
  if (error || !data) return { error: explain(error?.code, "This chapter is no longer in Trash.") };
  await expireWork(supabase, data.work_id, await workSlug(supabase, data.work_id));
  refresh();
  return { done: "Chapter restored as a draft, at the end of the work." };
}

export async function purgeChapter(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z
    .object({ workId: id, sectionId: id, confirm: z.string().trim().max(120) })
    .safeParse({
      workId: field(formData, "workId"),
      sectionId: field(formData, "sectionId"),
      confirm: field(formData, "confirm"),
    });
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data: section } = await supabase
    .from("work_sections")
    .select("slug, work_id")
    .eq("id", input.data.sectionId)
    .maybeSingle();
  if (!section || section.slug !== input.data.confirm) {
    return { error: "Type the chapter's web address exactly to delete it permanently." };
  }
  const { error } = await supabase.rpc("purge_section", {
    p_section_id: input.data.sectionId,
    p_confirm_slug: input.data.confirm,
  });
  if (error) return { error: explain(error.code, "This chapter is not in Trash.") };
  await expireWork(supabase, section.work_id, await workSlug(supabase, section.work_id));
  refresh();
  return { done: "Chapter deleted permanently." };
}

/**
 * The work's description (`excerpt`; Phase 5 close-out): the author's own short text for the
 * catalogue, listings, link previews and a protected work's public page (FR-29). Saved to the
 * draft like the title, so readers see it only after the next Publish; the database allows the
 * write to the aal2 administrator only (RLS) and checks the text (`is_clean_text`, 2,000).
 */
export async function saveWorkDescription(
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z.object({ workId: id, description: descriptionSchema }).safeParse({
    workId: field(formData, "workId"),
    description: field(formData, "description") ?? "",
  });
  if (!input.success) {
    return { error: input.error.issues[0]?.message ?? "The description could not be read." };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_drafts")
    .update({ excerpt: input.data.description === "" ? null : input.data.description })
    .eq("work_id", input.data.workId)
    .select("work_id")
    .maybeSingle();
  if (error || !data) return { error: explain(error?.code, "This work no longer exists.") };
  refresh();
  return { done: "Description saved to the draft. Readers see it after the next Publish." };
}

/* ── Collections and series ─────────────────────────────────────────────────────────── */

const descriptionSchema = z
  .string()
  .transform((value) => value.normalize("NFC"))
  .pipe(
    z
      .string()
      .max(2000, "Descriptions can be up to 2,000 characters.")
      .refine((value) => !/[\u0000-\u0008\u000B-\u001F\u007F]/.test(value), "Invalid characters."),
  );

export async function createCollection(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z
    .object({
      kind: z.enum(["collection", "series"], "Choose collection or series."),
      lang: z.enum(LANGS, "Choose a language."),
      title: titleSchema,
      slug: slugSchema,
    })
    .safeParse({
      kind: field(formData, "kind"),
      lang: field(formData, "lang"),
      title: field(formData, "title"),
      slug: field(formData, "slug"),
    });
  if (!input.success) {
    return { error: input.error.issues[0]?.message ?? "The collection could not be read." };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("collections")
    .insert({ ...input.data })
    .select("id")
    .single();
  if (error || !data) {
    return {
      error:
        error?.code === "23505"
          ? "Another collection already uses that web address."
          : explain(error?.code, "The collection could not be created."),
    };
  }
  redirect(`/admin/collections/${data.id}`);
}

export async function updateCollection(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z
    .object({ collectionId: id, title: titleSchema, description: descriptionSchema })
    .safeParse({
      collectionId: field(formData, "collectionId"),
      title: field(formData, "title"),
      description: field(formData, "description") ?? "",
    });
  if (!input.success) {
    return { error: input.error.issues[0]?.message ?? "The details could not be read." };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("collections")
    .update({
      title: input.data.title,
      description: input.data.description === "" ? null : input.data.description,
    })
    .eq("id", input.data.collectionId)
    .select("id, slug")
    .maybeSingle();
  if (error || !data) return { error: explain(error?.code, "This collection no longer exists.") };
  updateTag(cacheTags.catalogue);
  updateTag(cacheTags.collection(data.id));
  updateTag(cacheTags.collectionSlug(data.slug));
  refresh();
  return {
    done: "Details saved. (Collection details are live: they change at once if published.)",
  };
}

const collectionRef = (formData: FormData) => id.safeParse(field(formData, "collectionId"));

export async function setCollectionPublished(
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const collectionId = collectionRef(formData);
  const publish = field(formData, "publish") === "1";
  if (!collectionId.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc(
    publish ? "publish_collection" : "unpublish_collection",
    {
      p_collection_id: collectionId.data,
    },
  );
  if (error || !data) return { error: explain(error?.code, "This collection no longer exists.") };
  updateTag(cacheTags.catalogue);
  updateTag(cacheTags.collection(data.id));
  updateTag(cacheTags.collectionSlug(data.slug));
  refresh();
  return { done: publish ? "Published." : "Unpublished." };
}

/** Deletes a collection (never its works); only once it is unpublished. */
export async function deleteCollection(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z.object({ collectionId: id, confirm: z.string().trim().max(120) }).safeParse({
    collectionId: field(formData, "collectionId"),
    confirm: field(formData, "confirm"),
  });
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data: collection } = await supabase
    .from("collections")
    .select("slug, status")
    .eq("id", input.data.collectionId)
    .maybeSingle();
  if (!collection || collection.slug !== input.data.confirm) {
    return { error: "Type the collection's web address exactly to delete it." };
  }
  if (collection.status !== "draft")
    return { error: "Unpublish the collection before deleting it." };
  const { data, error } = await supabase
    .from("collections")
    .delete()
    .eq("id", input.data.collectionId)
    .select("id");
  if (error || !data || data.length !== 1) {
    return { error: explain(error?.code, "The collection could not be deleted.") };
  }
  updateTag(cacheTags.catalogue);
  updateTag(cacheTags.collection(input.data.collectionId));
  updateTag(cacheTags.collectionSlug(collection.slug));
  redirect("/admin/collections?deleted=1");
}

async function expireCollection(supabase: Supabase, collectionId: string) {
  updateTag(cacheTags.catalogue);
  updateTag(cacheTags.collection(collectionId));
  const { data } = await supabase
    .from("collections")
    .select("slug")
    .eq("id", collectionId)
    .maybeSingle();
  if (data) updateTag(cacheTags.collectionSlug(data.slug));
}

export async function addCollectionEntry(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z.object({ collectionId: id, workId: id }).safeParse({
    collectionId: field(formData, "collectionId"),
    workId: field(formData, "workId"),
  });
  if (!input.success) return { error: "Choose a work to add." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("add_collection_item", {
    p_collection_id: input.data.collectionId,
    p_work_id: input.data.workId,
  });
  if (error) {
    return {
      error:
        error.code === "23505"
          ? "That work is already in this collection."
          : explain(error.code, "The collection or the work no longer exists."),
    };
  }
  await expireCollection(supabase, input.data.collectionId);
  refresh();
  return { done: "Added at the end." };
}

export async function removeCollectionEntry(
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z.object({ collectionId: id, workId: id }).safeParse({
    collectionId: field(formData, "collectionId"),
    workId: field(formData, "workId"),
  });
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_collection_item", {
    p_collection_id: input.data.collectionId,
    p_work_id: input.data.workId,
  });
  if (error) return { error: explain(error.code, "That entry no longer exists.") };
  await expireCollection(supabase, input.data.collectionId);
  refresh();
  return { done: "Removed from the collection (the work itself is unchanged)." };
}

export async function moveCollectionEntry(
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z.object({ collectionId: id, workId: id, direction }).safeParse({
    collectionId: field(formData, "collectionId"),
    workId: field(formData, "workId"),
    direction: field(formData, "direction"),
  });
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const { data: moved, error } = await supabase.rpc("move_collection_item", {
    p_collection_id: input.data.collectionId,
    p_work_id: input.data.workId,
    p_direction: input.data.direction,
  });
  if (error) return { error: explain(error.code, "That entry no longer exists.") };
  if (moved) await expireCollection(supabase, input.data.collectionId);
  refresh();
  return {
    moved: Boolean(moved),
    done: moved
      ? input.data.direction < 0
        ? "Moved up."
        : "Moved down."
      : `The entry is already ${input.data.direction < 0 ? "first" : "last"}.`,
  };
}

/* ── Home favourites (D3, migration 17) ──────────────────────────────────────────────── */

/** At most three, the database's own limit (public.set_featured_works). */
const MAX_FAVOURITES = 3;

/** The database's explanations for refusing a selection, shown as written. */
const FAVOURITE_REFUSALS = new Set([
  "At most three favourites.",
  "A work can be a favourite only once.",
  "A favourite is missing.",
  "Only published works can be favourites.",
]);

async function currentFavourites(supabase: Supabase): Promise<string[] | null> {
  const { data, error } = await supabase
    .from("works")
    .select("id")
    .not("featured_rank", "is", null)
    .order("featured_rank", { ascending: true });
  return error ? null : data.map((row) => row.id);
}

/** Saves the whole ordered selection in one database call; the home page is expired. */
async function saveFavourites(
  supabase: Supabase,
  ids: string[],
  done: string,
): Promise<ActionState> {
  const { error } = await supabase.rpc("set_featured_works", { p_work_ids: ids });
  if (error) {
    return {
      error:
        error.code === "22023" && FAVOURITE_REFUSALS.has(error.message)
          ? `${error.message} Nothing was changed.`
          : explain(error.code, "That work no longer exists."),
    };
  }
  updateTag(cacheTags.catalogue);
  refresh();
  return { done };
}

export async function addFavourite(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = id.safeParse(field(formData, "workId"));
  if (!input.success) return { error: "Choose a work to add." };
  const supabase = await createSupabaseServerClient();
  const ids = await currentFavourites(supabase);
  if (!ids) return { error: "The change could not be made. Nothing was changed; try again." };
  if (ids.includes(input.data)) return { error: "That work is already a favourite." };
  if (ids.length >= MAX_FAVOURITES) {
    return { error: "There are already three favourites: remove one first." };
  }
  return saveFavourites(supabase, [...ids, input.data], "Added at the end.");
}

export async function removeFavourite(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = id.safeParse(field(formData, "workId"));
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const ids = await currentFavourites(supabase);
  if (!ids) return { error: "The change could not be made. Nothing was changed; try again." };
  if (!ids.includes(input.data)) return { error: "That work is no longer a favourite." };
  return saveFavourites(
    supabase,
    ids.filter((workId) => workId !== input.data),
    "Removed from the favourites (the work itself is unchanged).",
  );
}

export async function moveFavourite(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await adminOrNull())) return { error: SESSION_EXPIRED };
  const input = z.object({ workId: id, direction }).safeParse({
    workId: field(formData, "workId"),
    direction: field(formData, "direction"),
  });
  if (!input.success) return { error: "The request could not be read." };
  const supabase = await createSupabaseServerClient();
  const ids = await currentFavourites(supabase);
  if (!ids) return { error: "The change could not be made. Nothing was changed; try again." };
  const from = ids.indexOf(input.data.workId);
  if (from < 0) return { error: "That work is no longer a favourite." };
  const to = from + input.data.direction;
  if (to < 0 || to >= ids.length) {
    return {
      moved: false,
      done: `The favourite is already ${input.data.direction < 0 ? "first" : "last"}.`,
    };
  }
  const next = [...ids];
  [next[from], next[to]] = [next[to]!, next[from]!];
  const result = await saveFavourites(
    supabase,
    next,
    input.data.direction < 0 ? "Moved up." : "Moved down.",
  );
  return result.error ? result : { ...result, moved: true };
}
