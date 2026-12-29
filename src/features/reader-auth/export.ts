import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { getTranslations } from "next-intl/server";
import { siteConfig } from "@/config/site";
import { openPicture } from "@/features/support/files";
import { requestSchema } from "@/features/support/shape";
import { shortDate } from "@/lib/i18n/dates";
import { readPublicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";
import type { ZipEntry } from "@/lib/zip";

/*
 * The reader's own copy of their personal information (FR-13, NFR-08; wider since the owner's
 * decision 10 of 2026-12-30). Everything is read with the reader's own session: RLS and the
 * database's functions return their rows only. What is left out is named in the file with the
 * reason, so the site never says that this is "everything".
 */
type Client = SupabaseClient<Database>;
type Words = Awaited<ReturnType<typeof getTranslations<"Export">>>;

/** Why each kind of record is not in the file; the wording is under Export.not in messages. */
export const NOT_INCLUDED = [
  "reporters",
  "safety",
  "signIns",
  "contact",
  "statistics",
  "secrets",
  "backups",
] as const;

const PAGE = 500;
type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
/** All rows of a list; the API gives at most 1,000 at a time. Null: something could not be read. */
async function every<T>(page: (from: number, to: number) => Page<T>): Promise<T[] | null> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error || !data) return null;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

/** The notices of the last 90 days, with what they say but not the reply's text. */
async function everyNotice(supabase: Client) {
  const all = [];
  let before: string | undefined;
  for (let page = 0; page < 100; page++) {
    const { data } = await supabase.rpc("my_notifications", { p_before: before, p_limit: 50 });
    all.push(...(data ?? []));
    if (!data || data.length < 50) break;
    before = data.at(-1)!.id;
  }
  return all.map(({ kind, created_at, unread, detail, comment_id }) => ({
    kind,
    created_at,
    unread,
    detail,
    comment_id,
  }));
}

/** The records of one reader; null when a part that must be there could not be read. */
export async function collectAccount(supabase: Client, user: User) {
  const id = user.id;
  const [profile, settings, comments, reactions, reports, grants] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, avatar_path, created_at")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("profile_settings")
      .select("preferred_locale, preferred_theme, updated_at")
      .eq("user_id", id)
      .maybeSingle(),
    every((from, to) =>
      supabase
        .from("comments")
        .select(
          "id, work_id, section_id, parent_id, body, status, created_at, edited_at, moderated_at",
        )
        .eq("user_id", id)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    every((from, to) =>
      supabase
        .from("reactions")
        .select("work_id, kind, created_at")
        .eq("user_id", id)
        .order("created_at")
        .order("work_id")
        .range(from, to),
    ),
    every((from, to) =>
      supabase
        .from("comment_reports")
        .select("comment_id, reason, created_at")
        .eq("reporter_id", id)
        .order("created_at")
        .order("comment_id")
        .range(from, to),
    ),
    // C7: the protected works this reader unlocked (title, address, date); never keys or hashes.
    supabase.rpc("my_work_grants"),
  ]);
  if (profile.error || settings.error || !comments || !reactions || !reports || grants.error) {
    return null;
  }
  // Later migrations (21, 22, 24, 25, 27, 30): what is not there yet is left out, never invented.
  const [reply, age, notices, acceptances, decisions, appeals, support, records] =
    await Promise.all([
      supabase.from("profile_settings").select("reply_emails").eq("user_id", id).maybeSingle(),
      supabase
        .from("profile_settings")
        .select("age_declared, age_declared_at")
        .eq("user_id", id)
        .maybeSingle(),
      everyNotice(supabase),
      supabase.from("terms_acceptances").select("version, accepted_at").order("accepted_at"),
      supabase
        .from("account_decisions")
        .select("id, level, category, reason, made_at, ends_at, over_at, over_how")
        .order("made_at"),
      supabase
        .from("appeals")
        .select("decision_id, body, created_at, outcome, answer, answered_at")
        .order("created_at"),
      supabase.rpc("support_mine", { p_full: true }),
      supabase.rpc("my_records"),
    ]);
  const own = (records.data ?? {}) as { removed_comments?: unknown[]; reports_sent?: unknown[] };
  const { avatar_path, ...shown } = profile.data ?? { avatar_path: null };
  return {
    avatarPath: avatar_path,
    records: {
      account: {
        id,
        email: user.email ?? null,
        created_at: user.created_at,
        email_confirmed_at: user.email_confirmed_at ?? null,
        last_sign_in_at: user.last_sign_in_at ?? null,
      },
      profile: { ...shown, picture: avatar_path ? "pictures/profile.webp" : null },
      age_confirmation: age.data?.age_declared
        ? { at_least: age.data.age_declared, confirmed_at: age.data.age_declared_at }
        : null,
      settings: settings.data,
      reply_emails: reply.data?.reply_emails ?? null,
      comments,
      removed_comments: own.removed_comments ?? [],
      reactions,
      reports: own.reports_sent ?? reports,
      protected_work_access: (grants.data ?? []).map((grant) => ({
        work_id: grant.work_id,
        slug: grant.slug,
        title: grant.title,
        granted_at: grant.granted_at,
        current: grant.current,
      })),
      notifications: notices,
      terms_acceptances: acceptances.data ?? [],
      account_decisions: decisions.data ?? [],
      appeals: appeals.data ?? [],
      support_requests: requestSchema.array().safeParse(support.data).data ?? [],
    },
  };
}
export type AccountCopy = NonNullable<Awaited<ReturnType<typeof collectAccount>>>;

async function ownAvatar(path: string): Promise<Blob | null> {
  const response = await fetch(
    `${readPublicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${path}`,
    { cache: "no-store" },
  ).catch(() => null);
  return response?.ok ? response.blob() : null;
}

/** The files of the archive one after another; a picture that cannot be read is named instead. */
export async function* accountFiles(
  supabase: Client,
  { avatarPath, records }: AccountCopy,
  t: Words,
  locale: string,
  now: Date,
): AsyncGenerator<ZipEntry> {
  const missing: string[] = [];
  let pictures = 0;
  const places = records.support_requests.flatMap((request) =>
    request.messages
      .flatMap((message) => message.files)
      .map((file, index) => ({ ...file, name: `pictures/${request.ref}-${index + 1}.webp` })),
  );
  yield {
    name: "account-data.json",
    data: `${JSON.stringify(
      {
        format: "reader-account-export",
        version: 2,
        exported_at: now.toISOString(),
        ...records,
        support_pictures: places.map(({ id, name }) => ({ id, file: name })),
        not_included: Object.fromEntries(NOT_INCLUDED.map((kind) => [kind, t(`not.${kind}`)])),
      },
      null,
      2,
    )}\n`,
  };
  const file = async (name: string, open: Promise<Blob | null>): Promise<ZipEntry[]> => {
    const picture = await open.catch(() => null);
    if (!picture) return (missing.push(name), []);
    pictures += 1;
    return [{ name, data: new Uint8Array(await picture.arrayBuffer()) }];
  };
  if (avatarPath) yield* await file("pictures/profile.webp", ownAvatar(avatarPath));
  for (const { id, name } of places) yield* await file(name, openPicture(supabase, id));
  yield {
    name: "README.txt",
    data: `${[
      t("title"),
      t("made", { date: shortDate(now.toISOString().slice(0, 10), locale) }),
      t("files"),
      `- ${t("data")}\n- ${pictures + missing.length > 0 ? t("pictures") : t("noPictures")}`,
      ...(missing.length > 0
        ? [`${t("missing")}\n${missing.map((n) => `- ${n}`).join("\n")}`]
        : []),
      t("notTitle"),
      NOT_INCLUDED.map((kind) => `- ${t(`not.${kind}`)}`).join("\n"),
      t("more", { address: `${siteConfig.url}/${locale}/help` }),
    ].join("\n\n")}\n`,
  };
}
