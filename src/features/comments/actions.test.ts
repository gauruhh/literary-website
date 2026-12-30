import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for the reader comment actions (Phase 5 C4 and C5; reactions: ../engagement/actions.test.ts): signed-out
 * readers are told to sign in and nothing is written, every write is scoped to the reader's
 * own rows, the honeypot answers like success without writing, a held comment is never
 * reported as public, and database codes become fixed answers. RLS and the database limiter
 * are tested by pgTAP; the journeys by e2e-auth/reader-account.spec.ts. Placeholder text only.
 */

const updateTag = vi.fn();
vi.mock("next/cache", () => ({ updateTag: (tag: string) => updateTag(tag) }));
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
vi.mock("@/lib/mail/soon", () => ({ mailSoon: () => undefined }));
const recordDeletion = vi.fn(async () => "recorded");
vi.mock("@/lib/recovery/notes", () => ({ recordDeletion }));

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
    rpc: async (name: string, args: unknown) => {
      calls.push(["rpc", name, args]);
      return { data: null, error: null };
    },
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

  it("counts refused comments for the flags, but not a failure or a restriction", async () => {
    for (const [code, counted] of [
      ["PT429", true],
      ["23514", true],
      ["PT423", false],
      ["XX000", false],
    ] as const) {
      calls.length = 0;
      result = { data: null, error: { code } };
      await postComment({ workId, body });
      expect(calls.some(([method]) => method === "rpc")).toBe(counted);
    }
  });

  it("says when the account itself may not comment", async () => {
    for (const [code, error] of [
      ["PT403", "suspended"],
      ["PT423", "paused"],
      ["PT428", "terms"],
    ]) {
      result = { data: null, error: { code: code! } };
      expect(await postComment({ workId, body })).toEqual({ ok: false, error });
    }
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
    recordDeletion.mockClear();
    expect(await deleteComment({ workId, commentId })).toEqual({ ok: false, error: "notAllowed" });
    result = { data: null, error: { code: "57014" } };
    expect(await deleteComment({ workId, commentId })).toEqual({ ok: false, error: "failed" });
    // "Not recorded yet" may only be said about something that is deleted.
    expect(recordDeletion).not.toHaveBeenCalled();
  });

  it("a deletion that is not recorded in the recovery system yet is done, and says so", async () => {
    result = { data: [{ id: commentId }], error: null };
    recordDeletion.mockResolvedValueOnce("late");
    expect(await deleteComment({ workId, commentId })).toEqual({ ok: true, late: true });
    expect(updateTag).toHaveBeenCalledTimes(1);
    recordDeletion.mockResolvedValueOnce("off");
    expect(await deleteComment({ workId, commentId })).toEqual({ ok: true });
  });

  it("signed out: sign in first", async () => {
    signedIn = false;
    expect(await editComment({ workId, commentId, body })).toEqual({ ok: false, error: "signIn" });
    expect(await deleteComment({ workId, commentId })).toEqual({ ok: false, error: "signIn" });
    expect(wrote()).toBe(false);
  });
});

describe("reportComment", () => {
  const report = { workId, commentId, category: "harassment" };

  it("needs a category, and words only for Other", async () => {
    const invalid = { ok: false, error: "invalid" };
    expect(await reportComment({ workId, commentId, reason: "Placeholder" })).toEqual(invalid);
    expect(await reportComment({ ...report, category: "other", reason: "  " })).toEqual(invalid);
    expect(wrote()).toBe(false);
    expect(await reportComment(report)).toEqual({ ok: true });
    expect(calls).toContainEqual([
      "insert",
      { comment_id: commentId, category: "harassment", serious: false, reason: null },
    ]);
  });

  it("treats a repeated report as done", async () => {
    result = { data: null, error: { code: "23505" } };
    expect(await reportComment(report)).toEqual({ ok: true });
  });

  it("draws the page anew only after a serious one, which spam never is", async () => {
    await reportComment(report);
    await reportComment({ ...report, category: "spam", serious: true });
    expect(updateTag).not.toHaveBeenCalled();
    await reportComment({ ...report, category: "threats", serious: true });
    expect(updateTag.mock.calls).toEqual([[`engagement:${workId}`]]);
  });

  it("sends the category as words while the database knows no categories", async () => {
    result = { data: null, error: { code: "PGRST204" } };
    await reportComment(report);
    expect(calls).toContainEqual(["insert", { comment_id: commentId, reason: "harassment" }]);
  });
});
