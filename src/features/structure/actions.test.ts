import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for the structure actions (parts, reading direction, chapter details, manga page
 * order): the authorisation gate, input validation, writes scoped to the work in the form,
 * fixed wording for database refusals, and which public pages are expired. The database rules
 * (triggers, audit, version checks) are tested by pgTAP; the journeys by e2e-auth.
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

type Result = { data: unknown; error: { code?: string } | null };
let rpcResult: Result = { data: null, error: null };
let tableResult: Result = { data: null, error: null };
let partFound = true;
const calls: unknown[][] = [];
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<Result>>(
  async () => rpcResult,
);
function from(table: string) {
  calls.push(["from", table]);
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "update", "delete", "eq"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  builder.maybeSingle = async () => ({
    data: table === "works" ? { slug: "placeholder-manga" } : partFound ? { id: "part" } : null,
  });
  builder.then = (resolve: (value: Result) => unknown) => resolve(tableResult);
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc, from }),
}));

const {
  createPart,
  deletePart,
  moveMangaPage,
  movePart,
  setChapterDetails,
  setReadingDirection,
  updatePart,
} = await import("./actions");

const workId = "11111111-1111-4111-8111-111111111111";
const partId = "22222222-2222-4222-8222-222222222222";
const sectionId = "33333333-3333-4333-8333-333333333333";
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
  tableResult = { data: null, error: null };
  partFound = true;
});

describe("authorisation and validation", () => {
  it("every action refuses without an administrator session, writing nothing", async () => {
    requireAdmin.mockRejectedValue(new AuthorizationError("mfa_required"));
    const anyForm = form({ workId, partId, sectionId, title: "x", slug: "x", direction: "1" });
    for (const action of [
      createPart,
      updatePart,
      deletePart,
      movePart,
      setReadingDirection,
      setChapterDetails,
      moveMangaPage,
    ]) {
      expect(await action({}, anyForm)).toEqual({
        error: "Your session has ended. Sign in again.",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("refuses malformed input before any database call", async () => {
    expect((await createPart({}, form({ workId, title: "", slug: "x" }))).error).toBeTruthy();
    expect(await setReadingDirection({}, form({ workId, direction: "ttb" }))).toEqual({
      error: "The change could not be made. Nothing was changed; try again.",
    });
    expect(
      await moveMangaPage({}, form({ sectionId, pageId: "../x", direction: "1", version: "1" })),
    ).toEqual({ error: "The change could not be made. Nothing was changed; try again." });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("parts", () => {
  it("creating a part expires the work's pages", async () => {
    expect(
      await createPart({}, form({ workId, title: "Placeholder part", slug: "part-1" })),
    ).toEqual({ done: "Part added." });
    expect(tags()).toEqual(
      expect.arrayContaining(["catalogue", `work:${workId}`, "work-slug:placeholder-manga"]),
    );
  });

  it("a used web address is explained", async () => {
    rpcResult = { data: null, error: { code: "23505" } };
    expect((await createPart({}, form({ workId, title: "x", slug: "x" }))).error).toMatch(
      /already used by another part/,
    );
  });

  it("updating and deleting are scoped to the work in the form", async () => {
    tableResult = { data: [{ id: partId }], error: null };
    await updatePart({}, form({ workId, partId, title: "x", slug: "x", cover: "" }));
    expect(calls).toContainEqual(["eq", "work_id", workId]);
    expect(calls).toContainEqual(["update", { title: "x", slug: "x", cover_media_id: null }]);
    calls.length = 0;
    await deletePart({}, form({ workId, partId }));
    expect(calls).toContainEqual(["eq", "work_id", workId]);
  });

  it("updating a part that is gone says so", async () => {
    tableResult = { data: [], error: null };
    expect(await updatePart({}, form({ workId, partId, title: "x", slug: "x" }))).toEqual({
      error: "This part no longer exists.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("a cover that is not this work's image is explained", async () => {
    tableResult = { data: null, error: { code: "23514" } };
    expect((await updatePart({}, form({ workId, partId, title: "x", slug: "x" }))).error).toMatch(
      /a cover is an image of this work/,
    );
  });

  it("moving a part of another work changes nothing", async () => {
    partFound = false;
    expect(await movePart({}, form({ workId, partId, direction: "-1" }))).toEqual({
      error: "This part no longer exists.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("moving reports the result and expires only when something moved", async () => {
    rpcResult = { data: true, error: null };
    expect(await movePart({}, form({ workId, partId, direction: "-1" }))).toEqual({
      moved: true,
      done: "Part moved up.",
    });
    updateTag.mockClear();
    rpcResult = { data: false, error: null };
    expect(await movePart({}, form({ workId, partId, direction: "1" }))).toEqual({
      moved: false,
      done: "The part is already last.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("reading direction, chapter details and manga pages", () => {
  it("reading direction expires the work's pages by id and address", async () => {
    rpcResult = { data: "placeholder-manga", error: null };
    expect(await setReadingDirection({}, form({ workId, direction: "rtl" }))).toEqual({
      done: "Reading direction saved.",
    });
    expect(tags()).toEqual([`work:${workId}`, "work-slug:placeholder-manga"]);
  });

  it("chapter details: empty part and cover mean none", async () => {
    await setChapterDetails({}, form({ workId, sectionId, part: "", cover: "" }));
    expect(rpc).toHaveBeenCalledWith("set_chapter_details", {
      p_work_id: workId,
      p_section_id: sectionId,
      p_part_id: null,
      p_cover_media_id: null,
    });
  });

  it("a page moved in another window is explained", async () => {
    rpcResult = { data: null, error: { code: "PT409" } };
    expect(
      await moveMangaPage({}, form({ sectionId, pageId: "p-1", direction: "1", version: "3" })),
    ).toEqual({
      error: "The chapter changed since this page was loaded. Reload the page and try again.",
    });
  });
});
