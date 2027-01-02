import "server-only";
import { parseLiteraryDoc, type LiteraryDoc } from "@/lib/content/doc/model";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { publicationStatus, type PublicationStatus } from "@/features/publishing/queries";
import type { WorkKind, WorkLang } from "./schema";

/*
 * Admin reads. They run as the signed-in administrator; RLS returns drafts only to an aal2
 * admin, so a caller without that session simply gets nothing.
 */

export type WorkListItem = {
  id: string;
  kind: WorkKind;
  lang: WorkLang;
  status: string;
  slug: string;
  title: string;
  updatedAt: string;
  /** Published, and whether the draft has changes readers do not see yet. */
  publication: PublicationStatus;
  publishedAt: string | null;
  isProtected: boolean;
};

export async function listWorks(): Promise<WorkListItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("works")
    .select(
      "id, kind, lang, status, slug, access_level, published_at, published_version, updated_at, work_drafts(title, version, updated_at)",
    )
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("Could not load works");
  return data.map((row) => ({
    id: row.id,
    kind: row.kind,
    lang: row.lang,
    status: row.status,
    slug: row.slug,
    title: row.work_drafts?.title ?? row.slug,
    updatedAt: row.work_drafts?.updated_at ?? row.updated_at,
    publication: publicationStatus(
      row.status,
      row.work_drafts?.version ?? 0,
      row.published_version,
    ),
    publishedAt: row.published_at,
    isProtected: row.access_level === "protected",
  }));
}

export type WorkForEditing = {
  id: string;
  kind: WorkKind;
  lang: WorkLang;
  status: string;
  slug: string;
  title: string;
  doc: LiteraryDoc;
  updatedAt: string;
  /** The draft's version for the optimistic-concurrency check. */
  version: number;
  /** False when the stored draft no longer passes validation (it is then not loaded). */
  docValid: boolean;
  /** The draft's description (`excerpt`): catalogue metadata, published with the work. */
  description: string;
};

export async function getWorkForEditing(id: string): Promise<WorkForEditing | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("works")
    .select(
      "id, kind, lang, status, slug, deleted_at, work_drafts(title, excerpt, doc, version, updated_at)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load the work");
  if (!data || data.deleted_at || !data.work_drafts) return null;

  const parsed = parseLiteraryDoc(data.work_drafts.doc);
  return {
    id: data.id,
    kind: data.kind,
    lang: data.lang,
    status: data.status,
    slug: data.slug,
    title: data.work_drafts.title,
    doc: parsed.ok ? parsed.doc : { type: "doc", content: [] },
    docValid: parsed.ok,
    updatedAt: data.work_drafts.updated_at,
    version: data.work_drafts.version,
    description: data.work_drafts.excerpt ?? "",
  };
}

/**
 * The signed-in administrator's local-recovery key (base64), created on first use by the
 * database. RLS returns it only to its own aal2 admin. Null if it can't be had, in which case
 * the editor works without local recovery and says so.
 */
export async function getRecoveryKey(userId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("editor_recovery_keys")
    .upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  const { data, error } = await supabase
    .from("editor_recovery_keys")
    .select("key")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  // PostgREST returns bytea as a backslash, "x", then hex.
  const hex = data.key.startsWith("\\x") ? data.key.slice(2) : null;
  if (!hex || !/^[0-9a-f]{64}$/i.test(hex)) return null;
  return Buffer.from(hex, "hex").toString("base64");
}
