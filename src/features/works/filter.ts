import { ALL_KINDS, LANGS, type WorkKind, type WorkLang } from "./schema";

/*
 * The works list's search, filters and order (P7-7 D), kept in the page's address so that Back,
 * reload and a copied link show the same list. Pure: the page filters what listWorks() returned.
 */

export const STATUS_FILTERS = ["all", "published", "draft", "changed"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export const SORT_LABELS = {
  edited: "Recently edited",
  published: "Recently published",
  title: "Title",
} as const;
export type WorksSort = keyof typeof SORT_LABELS;

export type WorksFilter = {
  q: string;
  status: StatusFilter;
  form: WorkKind | "all";
  lang: WorkLang | "all";
  sort: WorksSort;
};

export type FilterableWork = {
  title: string;
  slug: string;
  kind: WorkKind;
  lang: WorkLang;
  publication: "draft" | "published" | "changed";
  updatedAt: string;
  publishedAt: string | null;
};

type Query = Record<string, string | string[] | undefined>;

function oneOf<T extends string>(value: Query[string], allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function parseWorksFilter(query: Query): WorksFilter {
  return {
    q: typeof query.q === "string" ? query.q.normalize("NFC").trim().slice(0, 200) : "",
    status: oneOf(query.status, STATUS_FILTERS, "all"),
    form: oneOf(query.form, ["all", ...ALL_KINDS] as const, "all"),
    lang: oneOf(query.lang, ["all", ...LANGS] as const, "all"),
    sort: oneOf(query.sort, Object.keys(SORT_LABELS) as WorksSort[], "edited"),
  };
}

/** The list's address with one or more filters changed; default values are left out. */
export function worksHref(filter: WorksFilter, change: Partial<WorksFilter> = {}): string {
  const next = { ...filter, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.status !== "all") params.set("status", next.status);
  if (next.form !== "all") params.set("form", next.form);
  if (next.lang !== "all") params.set("lang", next.lang);
  if (next.sort !== "edited") params.set("sort", next.sort);
  const query = params.toString();
  return query ? `/admin/works?${query}` : "/admin/works";
}

const inStatus = (work: FilterableWork, status: StatusFilter) =>
  status === "all" ||
  (status === "published" ? work.publication !== "draft" : work.publication === status);

export function countByStatus(works: readonly FilterableWork[]): Record<StatusFilter, number> {
  const count = (status: StatusFilter) => works.filter((work) => inStatus(work, status)).length;
  return {
    all: works.length,
    published: count("published"),
    draft: count("draft"),
    changed: count("changed"),
  };
}

const fold = (text: string) => text.normalize("NFC").toLocaleLowerCase("en");
const byTitle = new Intl.Collator(["ne", "en"], { sensitivity: "base", numeric: true });

export function filterWorks<T extends FilterableWork>(
  works: readonly T[],
  filter: WorksFilter,
): T[] {
  const words = fold(filter.q).split(/\s+/).filter(Boolean);
  const found = works.filter((work) => {
    const text = `${fold(work.title)} ${work.slug}`;
    return (
      inStatus(work, filter.status) &&
      (filter.form === "all" || work.kind === filter.form) &&
      (filter.lang === "all" || work.lang === filter.lang) &&
      words.every((word) => text.includes(word))
    );
  });
  return found.sort((a, b) => {
    if (filter.sort === "title") return byTitle.compare(a.title, b.title);
    if (filter.sort === "published") {
      // Works readers can see first, the newest first; drafts after them.
      const at = (work: T) => (work.publication === "draft" ? "" : (work.publishedAt ?? ""));
      const order = at(b).localeCompare(at(a));
      if (order !== 0) return order;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}
