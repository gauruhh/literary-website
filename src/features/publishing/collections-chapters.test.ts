import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for the chapter Trash and deletion actions, the work description and the
 * collection actions: typed confirmation before deletion, a published collection is never
 * deleted, the description's text rules, fixed wording for refusals, and which public pages
 * are expired. The database rules are tested by pgTAP; the journeys by e2e-auth.
 * Placeholder text only.
 */

class AuthorizationError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}
const requireAdmin = vi.fn(async () => ({}));
vi.mock("@/lib/auth/session", () => ({ AuthorizationError, requireAdmin: () => requireAdmin() }));
const updateTag = vi.fn();
const refresh = vi.fn();
vi.mock("next/cache", () => ({
  updateTag: (tag: string) => updateTag(tag),
  refresh: () => refresh(),
}));
class Redirect extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));

type Result = { data: unknown; error: { code?: string } | null };
let rpcResult: Result = { data: null, error: null };
/** What a query on each table answers (single row for maybeSingle/single, else as given). */
let tables: Record<string, Result> = {};
const calls: unknown[][] = [];
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<Result>>(
  async () => rpcResult,
);
function from(table: string) {
  const answer = () => tables[table] ?? { data: null, error: null };
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "insert", "update", "delete", "eq"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([table, method, ...args]);
      return builder;
    };
  }
  builder.maybeSingle = async () => answer();
  builder.single = async () => answer();
  builder.then = (resolve: (value: Result) => unknown) => resolve(answer());
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc, from }),
}));

const actions = await import("./actions");

const workId = "11111111-1111-4111-8111-111111111111";
const sectionId = "22222222-2222-4222-8222-222222222222";
const collectionId = "33333333-3333-4333-8333-333333333333";
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const tags = () => updateTag.mock.calls.map(([tag]) => tag as string);

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  requireAdmin.mockImplementation(async () => ({}));
  rpcResult = { data: null, error: null };
  tables = { works: { data: { slug: "placeholder-work" }, error: null } };
});

describe("chapters: unpublish, Trash, restore, delete", () => {
  it("each expires the pages of the chapter's own work (from the database's answer)", async () => {
    rpcResult = { data: { id: sectionId, work_id: workId }, error: null };
    expect(await actions.unpublishChapter({}, form({ workId, sectionId }))).toEqual({
      done: "Chapter unpublished.",
    });
    expect(tags()).toContain(`work:${workId}`);
    await expect(actions.trashChapter({}, form({ workId, sectionId }))).rejects.toThrow(
      `/admin/works/${workId}?chapterTrashed=1`,
    );
    expect(await actions.restoreChapter({}, form({ workId, sectionId }))).toEqual({
      done: "Chapter restored as a draft, at the end of the work.",
    });
  });

  it("refusals are explained without database detail", async () => {
    rpcResult = { data: null, error: { code: "P0002" } };
    expect(await actions.trashChapter({}, form({ workId, sectionId }))).toEqual({
      error: "This chapter no longer exists or is already in Trash.",
    });
    expect(await actions.restoreChapter({}, form({ workId, sectionId }))).toEqual({
      error: "This chapter is no longer in Trash.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("permanent deletion needs the chapter's web address typed exactly", async () => {
    tables.work_sections = { data: { slug: "chapter-1", work_id: workId }, error: null };
    for (const confirm of ["", "chapter", "Chapter-1"]) {
      expect(await actions.purgeChapter({}, form({ workId, sectionId, confirm }))).toEqual({
        error: "Type the chapter's web address exactly to delete it permanently.",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
    expect(
      await actions.purgeChapter({}, form({ workId, sectionId, confirm: "chapter-1" })),
    ).toEqual({ done: "Chapter deleted permanently." });
    expect(rpc).toHaveBeenCalledWith("purge_section", {
      p_section_id: sectionId,
      p_confirm_slug: "chapter-1",
    });
  });

  it("a new chapter with a used address is explained; a good one opens its editor", async () => {
    rpcResult = { data: null, error: { code: "23505" } };
    expect(
      await actions.createChapter({}, form({ workId, title: "Placeholder", slug: "chapter-1" })),
    ).toEqual({ error: "Another chapter of this work already uses that web address." });
    rpcResult = { data: sectionId, error: null };
    await expect(
      actions.createChapter({}, form({ workId, title: "Placeholder", slug: "chapter-2" })),
    ).rejects.toThrow(`/admin/works/${workId}/chapters/${sectionId}`);
  });
});

describe("saveWorkDescription", () => {
  it("saves to the draft only, NFC, empty as none", async () => {
    tables.work_drafts = { data: { work_id: workId }, error: null };
    expect(
      (await actions.saveWorkDescription({}, form({ workId, description: "क़" }))).done,
    ).toMatch(/^Description saved to the draft/);
    expect(calls).toContainEqual(["work_drafts", "update", { excerpt: "क़".normalize("NFC") }]);
    await actions.saveWorkDescription({}, form({ workId, description: "" }));
    expect(calls).toContainEqual(["work_drafts", "update", { excerpt: null }]);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("refuses control characters and more than 2,000 characters", async () => {
    expect(
      await actions.saveWorkDescription({}, form({ workId, description: "a\u0007b" })),
    ).toEqual({ error: "Invalid characters." });
    expect(
      await actions.saveWorkDescription({}, form({ workId, description: "a".repeat(2001) })),
    ).toEqual({ error: "Descriptions can be up to 2,000 characters." });
    expect(calls).toEqual([]);
  });

  it("keeps line breaks and tabs, which are part of the author's text", async () => {
    tables.work_drafts = { data: { work_id: workId }, error: null };
    await actions.saveWorkDescription({}, form({ workId, description: "line one\n\tline two" }));
    expect(calls).toContainEqual(["work_drafts", "update", { excerpt: "line one\n\tline two" }]);
  });
});

describe("collections", () => {
  it("creating: a used address is explained; a new one opens its page", async () => {
    const values = { kind: "series", lang: "ne", title: "Placeholder", slug: "series-1" };
    tables.collections = { data: null, error: { code: "23505" } };
    expect(await actions.createCollection({}, form(values))).toEqual({
      error: "Another collection already uses that web address.",
    });
    tables.collections = { data: { id: collectionId }, error: null };
    await expect(actions.createCollection({}, form(values))).rejects.toThrow(
      `/admin/collections/${collectionId}`,
    );
    expect(await actions.createCollection({}, form({ ...values, kind: "anthology" }))).toEqual({
      error: "Choose collection or series.",
    });
  });

  it("details are live: the catalogue and the collection's pages are expired", async () => {
    tables.collections = { data: { id: collectionId, slug: "series-1" }, error: null };
    await actions.updateCollection({}, form({ collectionId, title: "Placeholder" }));
    expect(tags()).toEqual(["catalogue", `collection:${collectionId}`, "collection-slug:series-1"]);
  });

  it("publishing and unpublishing call the matching database function", async () => {
    rpcResult = { data: { id: collectionId, slug: "series-1" }, error: null };
    expect(await actions.setCollectionPublished({}, form({ collectionId, publish: "1" }))).toEqual({
      done: "Published.",
    });
    expect(rpc).toHaveBeenLastCalledWith("publish_collection", { p_collection_id: collectionId });
    expect(await actions.setCollectionPublished({}, form({ collectionId, publish: "0" }))).toEqual({
      done: "Unpublished.",
    });
    expect(rpc).toHaveBeenLastCalledWith("unpublish_collection", { p_collection_id: collectionId });
  });

  it("deleting needs the typed address and an unpublished collection", async () => {
    tables.collections = { data: { slug: "series-1", status: "published" }, error: null };
    expect(await actions.deleteCollection({}, form({ collectionId, confirm: "series" }))).toEqual({
      error: "Type the collection's web address exactly to delete it.",
    });
    expect(await actions.deleteCollection({}, form({ collectionId, confirm: "series-1" }))).toEqual(
      { error: "Unpublish the collection before deleting it." },
    );
    expect(calls.some(([, method]) => method === "delete")).toBe(false);
  });

  it("deleting a draft collection removes it (never its works) and goes back to the list", async () => {
    // The first query reads the slug and status; the same stand-in answers both.
    tables.collections = {
      data: Object.assign([{ id: collectionId }], { slug: "series-1", status: "draft" }),
      error: null,
    };
    await expect(
      actions.deleteCollection({}, form({ collectionId, confirm: "series-1" })),
    ).rejects.toThrow("/admin/collections?deleted=1");
    expect(calls).toContainEqual(["collections", "delete"]);
    expect(calls.some(([table]) => table === "works")).toBe(false);
  });

  it("entries: add, remove and move expire the collection; a repeat add is explained", async () => {
    tables.collections = { data: { slug: "series-1" }, error: null };
    expect(await actions.addCollectionEntry({}, form({ collectionId, workId }))).toEqual({
      done: "Added at the end.",
    });
    expect(tags()).toContain("collection-slug:series-1");
    rpcResult = { data: null, error: { code: "23505" } };
    expect(await actions.addCollectionEntry({}, form({ collectionId, workId }))).toEqual({
      error: "That work is already in this collection.",
    });
    rpcResult = { data: null, error: null };
    expect((await actions.removeCollectionEntry({}, form({ collectionId, workId }))).done).toMatch(
      /the work itself is unchanged/,
    );
    updateTag.mockClear();
    rpcResult = { data: false, error: null };
    expect(
      await actions.moveCollectionEntry({}, form({ collectionId, workId, direction: "-1" })),
    ).toMatchObject({ moved: false });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("every collection action refuses without an administrator session", async () => {
    requireAdmin.mockRejectedValue(new AuthorizationError("unauthenticated"));
    for (const action of [
      actions.createCollection,
      actions.updateCollection,
      actions.setCollectionPublished,
      actions.deleteCollection,
      actions.addCollectionEntry,
      actions.removeCollectionEntry,
      actions.moveCollectionEntry,
      actions.saveWorkDescription,
    ]) {
      expect(await action({}, form({ collectionId, workId }))).toEqual({
        error: "Your session has ended. Sign in again.",
      });
    }
    expect(calls).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });
});
