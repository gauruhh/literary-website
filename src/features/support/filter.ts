import { isCategory, PRIORITIES } from "./categories";
import { QUIET, type QuietStep } from "./quiet";

/** The Studio's list of requests, as its address says it. */
export const VIEWS = {
  open: "Waiting for you",
  waiting: "Waiting for the sender",
  quiet: "Waiting too long",
  done: "Finished",
  all: "All",
} as const;
export type SupportView = keyof typeof VIEWS;
export type SupportFilter = {
  view: SupportView;
  category: string | null;
  priority: string | null;
  /** How long it has waited (quiet.ts). */
  quiet: QuietStep | null;
  /** A reference, or its number alone. */
  find: string;
  page: number;
};

export function parseFilter(query: Record<string, string | string[] | undefined>): SupportFilter {
  const text = (name: string) => (typeof query[name] === "string" ? query[name] : "");
  const has = (list: object, name: string) => Object.hasOwn(list, text(name));
  const page = Math.trunc(Number(text("page") || 1));
  return {
    view: has(VIEWS, "view") ? (text("view") as SupportView) : "open",
    category: isCategory(text("category")) ? text("category") : null,
    priority: has(PRIORITIES, "priority") ? text("priority") : null,
    quiet: has(QUIET, "quiet") ? (Number(text("quiet")) as QuietStep) : null,
    find: text("find").trim().slice(0, 30),
    page: page >= 1 && page <= 1000 ? page - 1 : 0,
  };
}

/** The address of the same list with something changed; it starts at its first page again. */
export function filterHref(filter: SupportFilter, change: Partial<SupportFilter> = {}) {
  const { view, category, priority, quiet, find, page } = { ...filter, page: 0, ...change };
  const query = new URLSearchParams({
    ...(view === "open" ? {} : { view }),
    ...(category ? { category } : {}),
    ...(priority ? { priority } : {}),
    ...(quiet ? { quiet: String(quiet) } : {}),
    ...(find ? { find } : {}),
    ...(page > 0 ? { page: String(page + 1) } : {}),
  }).toString();
  return `/admin/support${query ? `?${query}` : ""}`;
}
