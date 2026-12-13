import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * FR-19, admin side: this work's translation links and the works it could be linked with.
 * Runs as the aal2 administrator (RLS returns drafts and Trash to them only).
 */

export type TranslationWork = {
  id: string;
  slug: string;
  title: string;
  lang: string;
  status: string;
  inTrash: boolean;
  protected: boolean;
};

export type TranslationAdmin = {
  /** What this work is: "original" (has translations), "translation", or "none". */
  role: "original" | "translation" | "none";
  /** The original (for a translation) and the translations (for an original or a translation). */
  original: TranslationWork | null;
  translations: TranslationWork[];
  /** Works that may become this work's partner now: not in Trash, not this work. */
  candidates: (TranslationWork & { group: "none" | "original" })[];
};

export async function getTranslationAdmin(workId: string): Promise<TranslationAdmin | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("works")
    .select(
      "id, slug, title, lang, status, deleted_at, access_level, translation_group, work_drafts(title)",
    )
    .limit(2000);
  if (error) return null;
  const works = data.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title ?? row.work_drafts?.title ?? row.slug,
    lang: row.lang,
    status: row.status,
    inTrash: row.deleted_at !== null,
    protected: row.access_level === "protected",
    group: row.translation_group,
  }));
  const self = works.find((work) => work.id === workId);
  if (!self) return null;
  type Row = (typeof works)[number];
  const strip = (work: Row): TranslationWork => ({
    id: work.id,
    slug: work.slug,
    title: work.title,
    lang: work.lang,
    status: work.status,
    inTrash: work.inTrash,
    protected: work.protected,
  });

  const members = self.group ? works.filter((work) => work.group === self.group) : [];
  const original = members.find((work) => work.id === self.group) ?? null;
  const role = !self.group ? "none" : self.group === self.id ? "original" : "translation";
  const translations = members.filter((work) => work.id !== self.group);

  const candidates: TranslationAdmin["candidates"] = [];
  for (const work of works) {
    if (work.id === workId || work.inTrash) continue;
    if (work.group === null) candidates.push({ ...strip(work), group: "none" });
    else if (work.group === work.id) candidates.push({ ...strip(work), group: "original" });
  }
  return {
    role,
    original: original ? strip(original) : null,
    translations: translations.map(strip),
    candidates,
  };
}
