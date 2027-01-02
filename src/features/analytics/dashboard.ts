import "server-only";
import type { WorkKind, WorkLang } from "@/features/works/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  addDays,
  kathmanduStart,
  periodRanges,
  READING_KINDS,
  type PeriodDays,
  type Range,
} from "./report";

/*
 * Phase 6 dashboard data. Every number comes from the administrator-only (aal2) functions of
 * migration 15, called with the administrator's own session; RLS and the functions' own checks
 * refuse anyone else. Reading the health first also purges expired salts and identifiers (A4).
 * Before migration 15 is applied, the functions do not exist and the page says so.
 */

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type Health = {
  today: string;
  oldestSalt: string | null;
  saltDays: number;
  visitorRows: number;
  ceilingDays: number;
  totalBytes: number;
  /** A salt older than yesterday: expiry has not run (A4 warning). */
  expiryLate: boolean;
};

export type DayRow = { day: string; views: number; visitorDays: number; reads: number };
export type WorkRow = {
  id: string;
  slug: string;
  title: string;
  kind: WorkKind;
  lang: WorkLang;
  accessLevel: string;
  status: string;
  views: number;
  visitorDays: number;
  reads: number;
};
export type Totals = { views: number; visitorDays: number; reads: number; readingViews: number };

async function loadHealth(supabase: Client): Promise<Health | null> {
  const { data, error } = await supabase.rpc("analytics_health");
  const row = data?.[0];
  if (error || !row) return null;
  return {
    today: row.today,
    oldestSalt: row.oldest_salt,
    saltDays: row.salt_days,
    visitorRows: row.visitor_rows,
    ceilingDays: row.ceiling_days,
    totalBytes: row.total_bytes,
    expiryLate: row.oldest_salt !== null && row.oldest_salt < addDays(row.today, -1),
  };
}

async function loadDays(supabase: Client, range: Range): Promise<DayRow[]> {
  const { data, error } = await supabase.rpc("analytics_days", {
    p_from: range.from,
    p_to: range.to,
  });
  if (error) throw new Error("analytics_days failed");
  return (data ?? []).map((row) => ({
    day: row.day,
    views: row.views,
    visitorDays: row.visitor_days,
    reads: row.reads,
  }));
}

async function loadPages(supabase: Client, range: Range) {
  const { data, error } = await supabase.rpc("analytics_pages", {
    p_from: range.from,
    p_to: range.to,
  });
  if (error) throw new Error("analytics_pages failed");
  return data ?? [];
}

function totals(days: DayRow[], pages: { page_kind: string; views: number }[]): Totals {
  return {
    views: days.reduce((sum, day) => sum + day.views, 0),
    visitorDays: days.reduce((sum, day) => sum + day.visitorDays, 0),
    reads: days.reduce((sum, day) => sum + day.reads, 0),
    readingViews: pages
      .filter((page) => (READING_KINDS as readonly string[]).includes(page.page_kind))
      .reduce((sum, page) => sum + page.views, 0),
  };
}

/** Rows created in a Kathmandu-day range (counts only). */
async function countCreated(
  supabase: Client,
  table: "comments" | "reactions",
  range: Range,
  workId?: string,
): Promise<number | null> {
  let query = supabase
    .from(table)
    .select("work_id", { count: "exact", head: true })
    .gte("created_at", kathmanduStart(range.from))
    .lt("created_at", kathmanduStart(addDays(range.to, 1)));
  if (workId) query = query.eq("work_id", workId);
  const { count, error } = await query;
  return error ? null : (count ?? 0);
}

async function workDetails(supabase: Client, ids: string[]) {
  if (ids.length === 0) return new Map<string, Omit<WorkRow, "views" | "visitorDays" | "reads">>();
  const { data, error } = await supabase
    .from("works")
    .select("id, slug, title, kind, lang, access_level, status")
    .in("id", ids);
  if (error) throw new Error("works failed");
  return new Map(
    (data ?? []).map((work) => [
      work.id,
      {
        id: work.id,
        slug: work.slug,
        title: work.title ?? work.slug,
        kind: work.kind,
        lang: work.lang,
        accessLevel: work.access_level,
        status: work.status,
      },
    ]),
  );
}

export type Overview = {
  state: "ready";
  health: Health;
  current: Range;
  previous: Range;
  days: DayRow[];
  now: Totals;
  before: Totals;
  comments: { now: number | null; before: number | null };
  reactions: { now: number | null; before: number | null };
  works: WorkRow[];
  pages: { pageKind: string; locale: string; views: number }[];
  collections: { id: string; title: string; slug: string; views: number }[];
  referrers: { host: string; views: number }[];
  /** Null before migration 23. */
  audience: Record<"country" | "device", AudienceRow[]> | null;
};
export type AudienceRow = { name: string; views: number; visitorDays: number };

export async function loadOverview(
  period: PeriodDays,
): Promise<Overview | { state: "unavailable" }> {
  const supabase = await createSupabaseServerClient();
  const health = await loadHealth(supabase);
  if (!health) return { state: "unavailable" };
  const { current, previous } = periodRanges(health.today, period);

  const [days, daysBefore, pages, pagesBefore, workStats, referrers, comments, reactions, crowd] =
    await Promise.all([
      loadDays(supabase, current),
      loadDays(supabase, previous),
      loadPages(supabase, current),
      loadPages(supabase, previous),
      supabase.rpc("analytics_works", { p_from: current.from, p_to: current.to }),
      supabase.rpc("analytics_referrers", { p_from: current.from, p_to: current.to }),
      Promise.all([
        countCreated(supabase, "comments", current),
        countCreated(supabase, "comments", previous),
      ]),
      Promise.all([
        countCreated(supabase, "reactions", current),
        countCreated(supabase, "reactions", previous),
      ]),
      supabase.rpc("analytics_audience", { p_from: current.from, p_to: current.to }),
    ]);
  if (workStats.error || referrers.error) throw new Error("analytics failed");

  const stats = workStats.data ?? [];
  const details = await workDetails(
    supabase,
    stats.map((row) => row.work_id),
  );
  const works = stats.flatMap((row) => {
    const work = details.get(row.work_id);
    return work
      ? [{ ...work, views: row.views, visitorDays: row.visitor_days, reads: row.reads }]
      : [];
  });

  const collectionViews = new Map<string, number>();
  for (const page of pages) {
    if (page.collection_id) {
      collectionViews.set(
        page.collection_id,
        (collectionViews.get(page.collection_id) ?? 0) + page.views,
      );
    }
  }
  let collections: Overview["collections"] = [];
  if (collectionViews.size > 0) {
    const { data } = await supabase
      .from("collections")
      .select("id, title, slug")
      .in("id", [...collectionViews.keys()]);
    collections = (data ?? []).map((collection) => ({
      ...collection,
      views: collectionViews.get(collection.id) ?? 0,
    }));
    collections.sort((a, b) => b.views - a.views);
  }

  const pageViews = new Map<string, { pageKind: string; locale: string; views: number }>();
  for (const page of pages) {
    const key = `${page.page_kind}:${page.locale}`;
    const entry = pageViews.get(key) ?? { pageKind: page.page_kind, locale: page.locale, views: 0 };
    entry.views += page.views;
    pageViews.set(key, entry);
  }

  return {
    state: "ready",
    health,
    current,
    previous,
    days,
    now: totals(days, pages),
    before: totals(daysBefore, pagesBefore),
    comments: { now: comments[0], before: comments[1] },
    reactions: { now: reactions[0], before: reactions[1] },
    works,
    pages: [...pageViews.values()],
    collections,
    referrers: [...(referrers.data ?? [])].sort((a, b) => b.views - a.views),
    audience: crowd.error
      ? null
      : { country: audience(crowd.data, "country"), device: audience(crowd.data, "device") },
  };
}

/** One part of the audience: the most views first, "other" last. */
function audience(
  rows: { part: string; name: string; views: number; visitor_days: number }[],
  part: string,
): AudienceRow[] {
  return rows
    .filter((row) => row.part === part)
    .map(({ name, views, visitor_days }) => ({ name, views, visitorDays: visitor_days }))
    .sort((a, b) => +(a.name === "other") - +(b.name === "other") || b.views - a.views);
}

export type WorkReport = {
  state: "ready";
  health: Health;
  current: Range;
  work: Omit<WorkRow, "views" | "visitorDays" | "reads">;
  days: DayRow[];
  now: { views: number; visitorDays: number; reads: number };
  before: { views: number; visitorDays: number; reads: number };
  engagement: Record<string, number> | null;
  comments: { public: number | null; hidden: number | null; spam: number | null };
};

function sum(days: DayRow[]) {
  return days.reduce(
    (acc, day) => ({
      views: acc.views + day.views,
      visitorDays: acc.visitorDays + day.visitorDays,
      reads: acc.reads + day.reads,
    }),
    { views: 0, visitorDays: 0, reads: 0 },
  );
}

async function loadWorkDays(supabase: Client, workId: string, range: Range): Promise<DayRow[]> {
  const { data, error } = await supabase.rpc("analytics_work_days", {
    p_work_id: workId,
    p_from: range.from,
    p_to: range.to,
  });
  if (error) throw new Error("analytics_work_days failed");
  return (data ?? []).map((row) => ({
    day: row.day,
    views: row.views,
    visitorDays: row.visitor_days,
    reads: row.reads,
  }));
}

async function countComments(
  supabase: Client,
  workId: string,
  status: "approved" | "hidden" | "spam",
) {
  const { count, error } = await supabase
    .from("comments")
    .select("id", { count: "exact", head: true })
    .eq("work_id", workId)
    .eq("status", status);
  return error ? null : (count ?? 0);
}

export async function loadWorkReport(
  workId: string,
  period: PeriodDays,
): Promise<WorkReport | { state: "unavailable" } | { state: "missing" }> {
  const supabase = await createSupabaseServerClient();
  const health = await loadHealth(supabase);
  if (!health) return { state: "unavailable" };
  const details = await workDetails(supabase, [workId]);
  const work = details.get(workId);
  if (!work) return { state: "missing" };
  const { current, previous } = periodRanges(health.today, period);
  const [days, before, engagement, publicCount, hidden, spam] = await Promise.all([
    loadWorkDays(supabase, workId, current),
    loadWorkDays(supabase, workId, previous),
    supabase
      .from("work_engagement")
      .select("loved, heartbreaking, thought_provoking, beautiful, emotional, comments")
      .eq("work_id", workId)
      .maybeSingle(),
    countComments(supabase, workId, "approved"),
    countComments(supabase, workId, "hidden"),
    countComments(supabase, workId, "spam"),
  ]);
  return {
    state: "ready",
    health,
    current,
    work,
    days,
    now: sum(days),
    before: sum(before),
    engagement: engagement.error ? null : (engagement.data ?? {}),
    comments: { public: publicCount, hidden, spam },
  };
}

/** The last 30 days of one work, for the compact panel on its admin page (FR-16). */
export async function loadWorkSummary(
  workId: string,
): Promise<{ views: number; visitorDays: number; reads: number } | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const health = await loadHealth(supabase);
    if (!health) return null;
    const { current } = periodRanges(health.today, 30);
    return sum(await loadWorkDays(supabase, workId, current));
  } catch {
    return null;
  }
}

/** The last seven days of the whole site, for the Studio's dashboard; null if not available. */
export async function loadWeekSummary(): Promise<ReturnType<typeof sum> | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const health = await loadHealth(supabase);
    if (!health) return null;
    return sum(await loadDays(supabase, periodRanges(health.today, 7).current));
  } catch {
    return null;
  }
}
