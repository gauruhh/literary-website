import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for the reader comment and reaction actions (Phase 5 C3 to C5): signed-out
 * readers are told to sign in and nothing is written, every write is scoped to the reader's
 * own rows, the honeypot answers like success without writing, a held comment is never
 * reported as public, and database codes become fixed answers. RLS and the database limiter
 * are tested by pgTAP; the journeys by e2e-auth/reader-account.spec.ts. Placeholder text only.
 */

const updateTag = vi.fn();
vi.mock("next/cache", () => ({ updateTag: (tag: string) => updateTag(tag) }));
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));

const READER = "44444444-4444-4444-8444-444444444444";
let signedIn = true;
type Result = { data: unknown; error: { code?: string } | null };
let result: Result = { data: null, error: null };
/** Every call made on the query builder, in order: [method, ...args]. */
const calls: unknown[][] = [];

function from(table: string) {
  calls.push(["from", table]);
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "insert", "update", "delete", "eq"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  builder.single = async () => result;
  builder.then = (resolve: (value: Result) => unknown) => resolve(result);
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from,
    auth: {
      getClaims: async () => ({ data: signedIn ? { claims: { sub: READER } } : null }),
    },
  }),
}));
vi.mock("@/lib/auth/claims", () => ({
  viewerFromClaims: (claims: { sub: string }) => ({
    userId: claims.sub,
    aal: "aal1",
    isAdmin: false,
  }),
}));

const { deleteComment, editComment, postComment, reportComment } = await import("./actions");
const { toggleReaction } = await import("@/features/engagement/actions");

const workId = "11111111-1111-4111-8111-111111111111";
const commentId = "22222222-2222-4222-8222-222222222222";
const body = "Placeholder comment for a unit test.";
const wrote = () =>
  calls.some(([method]) => ["insert", "update", "delete"].includes(method as string));

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  signedIn = true;
  result = { data: null, error: null };
});

describe("postComment", () => {
  it("answers a filled honeypot like success and writes nothing", async () => {
    expect(await postComment({ workId, body, website: "https://spam.example" })).toEqual({
      ok: true,
    });
    expect(wrote()).toBe(false);
  });

  it("refuses invalid input without writing", async () => {
    expect(await postComment({ workId: "x", body })).toEqual({ ok: false, error: "invalid" });
    expect(await postComment({ workId, body: "" })).toEqual({ ok: false, error: "invalid" });
    expect(wrote()).toBe(false);
  });

  it("asks a signed-out visitor to sign in, writing nothing", async () => {
    signedIn = false;
    expect(await postComment({ workId, body })).toEqual({ ok: false, error: "signIn" });
    expect(wrote()).toBe(false);
  });

  it("posts and expires only the work's engagement tag", async () => {
    result = { data: { id: commentId, status: "approved" }, error: null };
    expect(await postComment({ workId, body })).toEqual({ ok: true, id: commentId });
    expect(calls).toContainEqual(["insert", { work_id: workId, parent_id: null, body }]);
    expect(updateTag.mock.calls).toEqual([[`engagement:${workId}`]]);
  });

  it("never reports a held comment as public", async () => {
    result = { data: { id: commentId, status: "held" }, error: null };
    expect(await postComment({ workId, body })).toEqual({ ok: false, error: "failed" });
  });

  it("maps the database limiter and checks to fixed answers", async () => {
    result = { data: null, error: { code: "PT429" } };
    expect(await postComment({ workId, body })).toEqual({ ok: false, error: "rateLimited" });
    result = { data: null, error: { code: "23514" } };
    expect(await postComment({ workId, body })).toEqual({ ok: false, error: "rejected" });
    result = { data: null, error: { code: "XX000" } };
    expect(await postComment({ workId, body })).toEqual({ ok: false, error: "failed" });
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("editing and deleting are limited to the reader's own comment", () => {
  it("edit filters by the reader's id", async () => {
    result = { data: [{ id: commentId }], error: null };
    expect(await editComment({ workId, commentId, body })).toEqual({ ok: true });
    expect(calls).toContainEqual(["eq", "user_id", READER]);
  });

  it("edit of a comment that is not (or no longer) the reader's own is refused", async () => {
    result = { data: [], error: null };
    expect(await editComment({ workId, commentId, body })).toEqual({
      ok: false,
      error: "notAllowed",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("delete filters by the reader's id and refuses anything else", async () => {
    result = { data: [{ id: commentId }], error: null };
    expect(await deleteComment({ workId, commentId })).toEqual({ ok: true });
    expect(calls).toContainEqual(["eq", "user_id", READER]);
    result = { data: [], error: null };
    expect(await deleteComment({ workId, commentId })).toEqual({ ok: false, error: "notAllowed" });
  });

  it("signed out: sign in first", async () => {
    signedIn = false;
    expect(await editComment({ workId, commentId, body })).toEqual({ ok: false, error: "signIn" });
    expect(await deleteComment({ workId, commentId })).toEqual({ ok: false, error: "signIn" });
    expect(wrote()).toBe(false);
  });
});

describe("reportComment", () => {
  it("needs a reason and treats a repeated report as done", async () => {
    expect(await reportComment({ workId, commentId, reason: "   " })).toEqual({
      ok: false,
      error: "invalid",
    });
    result = { data: null, error: { code: "23505" } };
    expect(await reportComment({ workId, commentId, reason: "Placeholder reason" })).toEqual({
      ok: true,
    });
  });
});

describe("toggleReaction", () => {
  it("signed out: sign in first, nothing written", async () => {
    signedIn = false;
    expect(await toggleReaction({ workId, kind: "loved", on: true })).toEqual({
      ok: false,
      error: "signIn",
    });
    expect(wrote()).toBe(false);
  });

  it("refuses an unknown reaction", async () => {
    expect(await toggleReaction({ workId, kind: "angry", on: true })).toEqual({
      ok: false,
      error: "failed",
    });
    expect(wrote()).toBe(false);
  });

  it("removes only the reader's own reaction", async () => {
    expect(await toggleReaction({ workId, kind: "loved", on: false })).toEqual({ ok: true });
    expect(calls).toContainEqual(["eq", "user_id", READER]);
    expect(updateTag.mock.calls).toEqual([[`engagement:${workId}`]]);
  });

  it("a repeated reaction holds; the limiter is reported", async () => {
    result = { data: null, error: { code: "23505" } };
    expect(await toggleReaction({ workId, kind: "loved", on: true })).toEqual({ ok: true });
    result = { data: null, error: { code: "PT429" } };
    expect(await toggleReaction({ workId, kind: "loved", on: true })).toEqual({
      ok: false,
      error: "rateLimited",
    });
  });
});
