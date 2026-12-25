import "server-only";
import {
  isTreePage,
  pageFileProblems,
  styleFileProblems,
  type MangaDoc,
  type PageFile,
  type StyleFile,
} from "@/lib/manga/model";
import { mangaDocSchema } from "@/lib/manga/schema";
import { derivedPath, downloadObject } from "@/lib/media/storage-rest";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/* Admin reads of a manga chapter's draft and its imported page files (aal2 RLS). */

export type MangaDraft = {
  version: number;
  doc: MangaDoc | null;
  docValid: boolean;
  confirmed: boolean;
  confirmedAt: string | null;
  acknowledged: boolean;
};

export async function getMangaDraft(sectionId: string): Promise<MangaDraft | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("work_section_drafts")
    .select(
      "version, manga_doc, import_confirmed_version, import_confirmed_at, import_warnings_acknowledged",
    )
    .eq("section_id", sectionId)
    .maybeSingle();
  if (!data) return null;
  const parsed = mangaDocSchema.safeParse(data.manga_doc);
  return {
    version: data.version,
    doc: parsed.success ? parsed.data : null,
    docValid: parsed.success,
    confirmed: data.import_confirmed_version === data.version,
    confirmedAt: data.import_confirmed_at,
    acknowledged: data.import_warnings_acknowledged ?? false,
  };
}

async function readJson(token: string, id: string): Promise<unknown> {
  const bytes = await downloadObject(token, derivedPath(id, "json"));
  if (!bytes) return null;
  try {
    return JSON.parse(bytes.toString("utf8"));
  } catch {
    return null;
  }
}

/** One page and the stylesheet, re-validated before they are rendered. */
export async function loadMangaPage(
  doc: MangaDoc,
  index: number,
): Promise<{ page: PageFile; style: StyleFile | null } | null> {
  const entry = doc.pages[index];
  if (!entry || !isTreePage(entry)) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  const [page, style] = await Promise.all([
    readJson(token, entry.tree),
    doc.style ? readJson(token, doc.style) : Promise.resolve(null),
  ]);
  if (pageFileProblems(page).length > 0) return null;
  return {
    page: page as PageFile,
    style: style && styleFileProblems(style).length === 0 ? (style as StyleFile) : null,
  };
}

export type MangaRevision = { id: string; reason: string; createdAt: string; pages: number };

/** The chapter's saved versions that hold pages, newest first (admin, RLS aal2). */
export async function listMangaRevisions(sectionId: string): Promise<MangaRevision[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_revisions")
    .select("id, reason, created_at, manga_doc")
    .eq("section_id", sectionId)
    .not("manga_doc", "is", null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(50);
  if (error) throw new Error("Could not load the history");
  return data.map((row) => {
    const doc = mangaDocSchema.safeParse(row.manga_doc);
    return {
      id: row.id,
      reason: row.reason,
      createdAt: row.created_at,
      pages: doc.success ? doc.data.pages.length : 0,
    };
  });
}
