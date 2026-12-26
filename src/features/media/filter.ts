/* The media library's search and filter (P7-7 F), kept in the page's address. Pure. */

export const MEDIA_SHOW = {
  all: "All files",
  image: "Images",
  pdf: "PDFs",
  unused: "Not used",
} as const;
type LibraryFile = { id: string; derived: { id: string }[] };
export type MediaFilter = { q: string; show: keyof typeof MEDIA_SHOW };

export function parseMediaFilter(
  query: Record<string, string | string[] | undefined>,
): MediaFilter {
  const { q, show } = query;
  return {
    q: typeof q === "string" ? q.normalize("NFC").trim().slice(0, 200) : "",
    show:
      typeof show === "string" && Object.hasOwn(MEDIA_SHOW, show)
        ? (show as MediaFilter["show"])
        : "all",
  };
}

export function mediaHref(filter: MediaFilter, change: Partial<MediaFilter>): string {
  const next = { ...filter, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.show !== "all") params.set("show", next.show);
  const query = params.toString();
  return query ? `/admin/media?${query}` : "/admin/media";
}

/** `used` is null when it could not be established: then nothing is called unused. */
export function filterMedia<T extends LibraryFile & { kind: string; filename: string }>(
  items: T[],
  filter: MediaFilter,
  used: Set<string> | null,
): T[] {
  const q = filter.q.toLocaleLowerCase();
  return items.filter(
    (item) =>
      (filter.show === "all" ||
        (filter.show === "unused"
          ? used !== null && !inUse(used, item)
          : item.kind === filter.show)) &&
      (q === "" || item.filename.normalize("NFC").toLocaleLowerCase().includes(q)),
  );
}

/** Whether a library file, or one of its prepared copies, is among the files in use. */
export const inUse = (used: Set<string>, item: LibraryFile) =>
  used.has(item.id) || item.derived.some((copy) => used.has(copy.id));
