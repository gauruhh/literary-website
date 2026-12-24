import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for the publishing and Trash actions: the authorisation gate, input validation,
 * the wording of every refusal (database detail never reaches the page; the database's own
 * figure and manga explanations do), which public pages are expired, and the typed
 * confirmation before permanent deletion. The database rules are tested by pgTAP; the whole
 * journeys by e2e-auth.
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

type Result = { data: unknown; error: { code?: string; message?: string } | null };
let rpcResult: Result = { data: null, error: null };
let slugRow: { slug: string } | null = null;
/** Whether the chapter asked for belongs to the work asked for. */
let chapterMatches = true;
let listedIn: { collection_id: string }[] = [];
/** The current favourites, in rank order (D3). */
let favouriteRows: { id: string }[] = [];
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<Result>>(
  async () => rpcResult,
);
function from(table: string) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    not: () => builder,
    order: () => builder,
    maybeSingle: async () => ({
      data: table === "works" ? slugRow : table === "work_sections" && chapterMatches ? {} : null,
    }),
    then: (resolve: (value: { data: unknown; error: null }) => unknown) =>
      resolve({
        data: table === "collection_items" ? listedIn : table === "works" ? favouriteRows : [],
        error: null,
      }),
  };
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc, from }),
}));

const {
  addFavourite,
  moveChapter,
  moveFavourite,
  removeFavourite,
  publishChapter,
  publishWork,
  purgeWork,
  restoreWork,
  trashWork,
  unpublishWork,
} = await import("./actions");

const workId = "11111111-1111-4111-8111-111111111111";
const collectionId = "33333333-3333-4333-8333-333333333333";
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const tags = () => updateTag.mock.calls.map(([tag]) => tag as string).sort();

beforeEach(() => {
  vi.clearAllMocks();
  requireAdmin.mockImplementation(async () => ({}));
  rpcResult = { data: null, error: null };
  slugRow = { slug: "placeholder-work" };
  chapterMatches = true;
  listedIn = [];
  favouriteRows = [];
});

describe("publishWork", () => {
  const request = form({ workId, version: "4" });

  it("refuses without an administrator session and publishes nothing", async () => {
    requireAdmin.mockRejectedValueOnce(new AuthorizationError("mfa_required"));
    expect(await publishWork({}, request)).toEqual({
      error: "Your session has ended. Sign in again.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("needs the previewed version", async () => {
    for (const version of ["", "0", "-1", "1.5", "x"]) {
      expect(await publishWork({}, form({ workId, version }))).toEqual({
        error: "The request could not be read.",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("publishes exactly the previewed version, expires the work, its collections and the catalogue", async () => {
    rpcResult = { data: { id: workId, slug: "placeholder-work" }, error: null };
    listedIn = [{ collection_id: collectionId }];
    await expect(publishWork({}, request)).rejects.toThrow(`/admin/works/${workId}?published=1`);
    expect(rpc).toHaveBeenCalledWith("publish_work", {
      p_work_id: workId,
      p_expected_version: 4,
    });
    expect(tags()).toEqual(
      [
        "catalogue",
        `work:${workId}`,
        "work-slug:placeholder-work",
        `collection:${collectionId}`,
      ].sort(),
    );
  });

  it("explains a draft changed after the preview", async () => {
    rpcResult = { data: null, error: { code: "PT409", message: "x" } };
    expect((await publishWork({}, request)).error).toMatch(/^The draft changed after this preview/);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("passes the database's own figure and manga explanations through", async () => {
    rpcResult = {
      data: null,
      error: {
        code: "22023",
        message: "Image 2 needs alternative text, or must be marked decorative.",
      },
    };
    expect(await publishWork({}, request)).toEqual({
      error: "Image 2 needs alternative text, or must be marked decorative.",
    });
    rpcResult = {
      data: null,
      error: { code: "22023", message: "Review and acknowledge the import warnings first." },
    };
    expect(await publishWork({}, request)).toEqual({
      error: "Review and acknowledge the import warnings first.",
    });
  });

  it("does not pass any other database message through", async () => {
    rpcResult = { data: null, error: { code: "22023", message: "internal: column x of y" } };
    expect(await publishWork({}, request)).toEqual({
      error: "There is nothing to publish yet: add text or an image.",
    });
    rpcResult = { data: null, error: { code: "XX000", message: "secret detail" } };
    expect(await publishWork({}, request)).toEqual({
      error: "The change could not be made. Nothing was changed; try again.",
    });
    rpcResult = { data: null, error: { code: "P0002", message: "Work not found." } };
    expect(await publishWork({}, request)).toEqual({
      error: "This work no longer exists or is in Trash.",
    });
  });
});

describe("unpublish, Trash and restore", () => {
  it("unpublishing expires the work's pages and refreshes the admin page", async () => {
    rpcResult = { data: { id: workId, slug: "placeholder-work" }, error: null };
    expect((await unpublishWork({}, form({ workId }))).done).toMatch(/^Unpublished\./);
    expect(tags()).toContain(`work:${workId}`);
    expect(tags()).toContain("catalogue");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("refuses malformed ids", async () => {
    for (const action of [unpublishWork, trashWork, restoreWork]) {
      expect(await action({}, form({ workId: "nope" }))).toEqual({
        error: "The request could not be read.",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("moving to Trash expires the pages, then goes to Trash", async () => {
    rpcResult = { data: { id: workId, slug: "placeholder-work" }, error: null };
    await expect(trashWork({}, form({ workId }))).rejects.toThrow("/admin/trash");
    expect(tags()).toContain("work-slug:placeholder-work");
  });

  it("restoring says it is a draft again", async () => {
    rpcResult = { data: { id: workId, slug: "placeholder-work" }, error: null };
    expect(await restoreWork({}, form({ workId }))).toEqual({
      done: "Restored as a draft. Publish it again when you are ready.",
    });
  });
});

describe("purgeWork (permanent deletion)", () => {
  it("needs the work's web address typed exactly, and deletes nothing otherwise", async () => {
    for (const confirm of ["", "placeholder", "Placeholder-Work", "placeholder-work-x"]) {
      expect(await purgeWork({}, form({ workId, confirm }))).toEqual({
        error: "Type the work's web address exactly to delete it permanently.",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses when the work cannot be found", async () => {
    slugRow = null;
    expect((await purgeWork({}, form({ workId, confirm: "placeholder-work" }))).error).toBe(
      "Type the work's web address exactly to delete it permanently.",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("deletes with the typed address and expires the collections found before deletion", async () => {
    listedIn = [{ collection_id: collectionId }];
    expect(await purgeWork({}, form({ workId, confirm: " placeholder-work " }))).toEqual({
      done: "Deleted permanently.",
    });
    expect(rpc).toHaveBeenCalledWith("purge_work", {
      p_work_id: workId,
      p_confirm_slug: "placeholder-work",
    });
    expect(tags()).toContain(`collection:${collectionId}`);
    expect(tags()).toContain("work-slug:placeholder-work");
  });

  it("explains a work that is not in Trash, expiring nothing", async () => {
    rpcResult = { data: null, error: { code: "P0002", message: "x" } };
    expect(await purgeWork({}, form({ workId, confirm: "placeholder-work" }))).toEqual({
      error: "This work is not in Trash.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("chapters belong to the work in the form", () => {
  const sectionId = "22222222-2222-4222-8222-222222222222";

  it("publishing a chapter of another work changes nothing", async () => {
    chapterMatches = false;
    expect(await publishChapter({}, form({ workId, sectionId, version: "2" }))).toEqual({
      error: "This chapter no longer exists or is in Trash.",
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("publishing a chapter of this work publishes the previewed version", async () => {
    rpcResult = { data: { id: sectionId, work_id: workId }, error: null };
    await expect(publishChapter({}, form({ workId, sectionId, version: "2" }))).rejects.toThrow(
      `/admin/works/${workId}/chapters/${sectionId}?published=1`,
    );
    expect(rpc).toHaveBeenCalledWith("publish_section", {
      p_section_id: sectionId,
      p_expected_version: 2,
    });
    expect(tags()).toContain(`work:${workId}`);
  });

  it("moving a chapter of another work changes nothing", async () => {
    chapterMatches = false;
    expect(await moveChapter({}, form({ workId, sectionId, direction: "-1" }))).toEqual({
      error: "This chapter no longer exists or is in Trash.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("moving says when the chapter is already at that end", async () => {
    rpcResult = { data: false, error: null };
    expect(await moveChapter({}, form({ workId, sectionId, direction: "1" }))).toEqual({
      moved: false,
      done: "The chapter is already last.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("home favourites (D3)", () => {
  const [a, b, c, d] = ["a", "b", "c", "d"].map(
    (n) => `${n.repeat(8)}-1111-4111-8111-111111111111`,
  ) as [string, string, string, string];
  const saved = () => rpc.mock.calls.map(([name, args]) => [name, args.p_work_ids]);

  it("refuses without an administrator session and saves nothing", async () => {
    requireAdmin.mockImplementation(async () => {
      throw new AuthorizationError("aal1");
    });
    expect(await addFavourite({}, form({ workId: a }))).toEqual({
      error: "Your session has ended. Sign in again.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("adds at the end, saving the whole order in one call and expiring the catalogue", async () => {
    favouriteRows = [{ id: a }, { id: b }];
    expect(await addFavourite({}, form({ workId: c }))).toEqual({ done: "Added at the end." });
    expect(saved()).toEqual([["set_featured_works", [a, b, c]]]);
    expect(tags()).toEqual(["catalogue"]);
    expect(refresh).toHaveBeenCalled();
  });

  it("refuses a fourth, a duplicate or a malformed id without calling the database", async () => {
    favouriteRows = [{ id: a }, { id: b }, { id: c }];
    expect((await addFavourite({}, form({ workId: d }))).error).toMatch(/already three/);
    expect((await addFavourite({}, form({ workId: a }))).error).toMatch(/already a favourite/);
    expect((await addFavourite({}, form({ workId: "not-a-uuid" }))).error).toBe(
      "Choose a work to add.",
    );
    expect(rpc).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("moves by swapping neighbours, and says when a favourite is already at that end", async () => {
    favouriteRows = [{ id: a }, { id: b }, { id: c }];
    expect(await moveFavourite({}, form({ workId: c, direction: "-1" }))).toEqual({
      done: "Moved up.",
      moved: true,
    });
    expect(saved()).toEqual([["set_featured_works", [a, c, b]]]);
    rpc.mockClear();
    expect(await moveFavourite({}, form({ workId: a, direction: "-1" }))).toEqual({
      moved: false,
      done: "The favourite is already first.",
    });
    expect((await moveFavourite({}, form({ workId: a, direction: "2" }))).error).toBe(
      "The request could not be read.",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("removes one and keeps the others in order", async () => {
    favouriteRows = [{ id: a }, { id: b }, { id: c }];
    expect((await removeFavourite({}, form({ workId: b }))).done).toMatch(/^Removed/);
    expect(saved()).toEqual([["set_featured_works", [a, c]]]);
    rpc.mockClear();
    expect((await removeFavourite({}, form({ workId: d }))).error).toBe(
      "That work is no longer a favourite.",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("passes only the database's own favourites explanations through", async () => {
    rpcResult = {
      data: null,
      error: { code: "22023", message: "Only published works can be favourites." },
    };
    expect(await addFavourite({}, form({ workId: a }))).toEqual({
      error: "Only published works can be favourites. Nothing was changed.",
    });
    rpcResult = { data: null, error: { code: "22023", message: "relation detail (internal)" } };
    expect((await addFavourite({}, form({ workId: a }))).error).not.toMatch(/internal/);
    rpcResult = { data: null, error: { code: "42501", message: "permission denied" } };
    expect(await addFavourite({}, form({ workId: a }))).toEqual({
      error: "Your session has ended. Sign in again.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });
});
