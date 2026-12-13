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
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<Result>>(
  async () => rpcResult,
);
function from(table: string) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    maybeSingle: async () => ({
      data: table === "works" ? slugRow : table === "work_sections" && chapterMatches ? {} : null,
    }),
    then: (resolve: (value: { data: unknown }) => unknown) =>
      resolve({ data: table === "collection_items" ? listedIn : [] }),
  };
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc, from }),
}));

const {
  moveChapter,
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
