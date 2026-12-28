/**
 * Cache tags for public reading pages (Phase 3 M4). Cached reads tag themselves with these;
 * the publishing actions expire exactly the tags of what they changed (updateTag), so only
 * the affected pages are rebuilt.
 *
 * - A work page is tagged with the work's id and its web address (the address tag also covers
 *   "not found" results, which have no id yet).
 * - A collection page is tagged with the collection and with every work it lists, so
 *   publishing, unpublishing or deleting a work refreshes the collections that show it.
 * - The home and listing pages read one catalogue, tagged `catalogue`; every action that
 *   changes what is published, or a published title, expires it (Phase 4 R2).
 * - A work's public reaction and comment totals are tagged `engagement:{id}`; a reader's
 *   reaction expires only that tag (Phase 5 C3), so the work's text stays cached.
 */
export const cacheTags = {
  work: (id: string) => `work:${id}`,
  workSlug: (slug: string) => `work-slug:${slug}`,
  collection: (id: string) => `collection:${id}`,
  collectionSlug: (slug: string) => `collection-slug:${slug}`,
  catalogue: "catalogue",
  /** The published versions of both policies (migration 22). */
  policies: "policies",
  engagement: (workId: string) => `engagement:${workId}`,
} as const;
