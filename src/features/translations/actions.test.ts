import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for the FR-19 Server Actions: the authorisation gate, input validation, which
 * work becomes the original, error wording and cache expiry. The database rules themselves
 * are tested by pgTAP 150 and the whole journey by e2e-auth/figures-translations.spec.ts.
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

type Row = { id: string; slug: string; translation_group: string | null };
let rows: Row[] = [];
let rpcError: { code?: string; message?: string } | null = null;
const rpc = vi.fn<
  (name: string, args: Record<string, string>) => Promise<{ error: typeof rpcError }>
>(async () => ({ error: rpcError }));

/** A tiny stand-in for the query builder calls the actions make on `works`. */
function from() {
  let result = rows;
  const builder = {
    select: () => builder,
    eq: (column: keyof Row, value: string) => {
      result = result.filter((row) => row[column] === value);
      return builder;
    },
    in: (column: keyof Row, values: string[]) => {
      result = result.filter((row) => values.includes(row[column] as string));
      return Promise.resolve({ data: result });
    },
    maybeSingle: () => Promise.resolve({ data: result[0] ?? null }),
    then: (resolve: (value: { data: Row[] }) => unknown) => resolve({ data: result }),
  };
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc, from }),
}));

const { linkTranslation, unlinkTranslation } = await import("./actions");

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

beforeEach(() => {
  vi.clearAllMocks();
  requireAdmin.mockImplementation(async () => ({}));
  rpcError = null;
  rows = [
    { id: A, slug: "work-a", translation_group: null },
    { id: B, slug: "work-b", translation_group: null },
    { id: C, slug: "work-c", translation_group: null },
  ];
});

describe("linkTranslation", () => {
  it("refuses without an administrator session and calls nothing", async () => {
    requireAdmin.mockRejectedValueOnce(new AuthorizationError("mfa_required"));
    const state = await linkTranslation({}, form({ workId: A, partnerId: B, role: "original" }));
    expect(state).toEqual({ error: "Your session has ended. Sign in again." });
    expect(rpc).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("does not swallow unexpected errors from the session check", async () => {
    requireAdmin.mockRejectedValueOnce(new Error("network"));
    await expect(
      linkTranslation({}, form({ workId: A, partnerId: B, role: "original" })),
    ).rejects.toThrow("network");
  });

  it("validates the form before calling the database", async () => {
    expect(await linkTranslation({}, form({ workId: A, partnerId: "", role: "original" }))).toEqual(
      { error: "Choose a work." },
    );
    expect(await linkTranslation({}, form({ workId: A, partnerId: B, role: "both" }))).toEqual({
      error: "Choose which work is the original.",
    });
    const badId = await linkTranslation({}, form({ workId: "x", partnerId: B, role: "original" }));
    expect(badId.error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps the role: this work as original, or as translation", async () => {
    await linkTranslation({}, form({ workId: A, partnerId: B, role: "original" }));
    expect(rpc).toHaveBeenLastCalledWith("link_translation", { p_original: A, p_translation: B });
    await linkTranslation({}, form({ workId: A, partnerId: B, role: "translation" }));
    expect(rpc).toHaveBeenLastCalledWith("link_translation", { p_original: B, p_translation: A });
  });

  it("expires the catalogue and every work of the group after linking", async () => {
    rpc.mockImplementationOnce(async () => {
      rows = rows.map((row) => (row.id === C ? row : { ...row, translation_group: A }));
      return { error: null };
    });
    const state = await linkTranslation({}, form({ workId: B, partnerId: A, role: "translation" }));
    expect(state).toEqual({ done: "Linked." });
    expect(updateTag.mock.calls.map(([tag]) => tag).sort()).toEqual(
      ["catalogue", `work:${A}`, `work:${B}`, "work-slug:work-a", "work-slug:work-b"].sort(),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("explains a refusal with fixed wording and expires nothing", async () => {
    rpcError = { code: "22023", message: "A work cannot be a translation of itself." };
    expect(await linkTranslation({}, form({ workId: A, partnerId: B, role: "original" }))).toEqual({
      error: "A work cannot be a translation of itself.",
    });
    rpcError = { code: "XX000", message: "internal detail that must not reach the page" };
    expect(await linkTranslation({}, form({ workId: A, partnerId: B, role: "original" }))).toEqual({
      error: "The link could not be changed. Nothing was changed; try again.",
    });
    expect(updateTag).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("unlinkTranslation", () => {
  it("refuses without an administrator session", async () => {
    requireAdmin.mockRejectedValueOnce(new AuthorizationError("unauthenticated"));
    expect(await unlinkTranslation({}, form({ workId: A }))).toEqual({
      error: "Your session has ended. Sign in again.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a malformed work id", async () => {
    expect(await unlinkTranslation({}, form({ workId: "not-a-uuid" }))).toEqual({
      error: "The form could not be read.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("expires the group as it was BEFORE the link was removed", async () => {
    rows = rows.map((row) => ({ ...row, translation_group: A }));
    rpc.mockImplementationOnce(async () => {
      rows = rows.map((row) => (row.id === C ? { ...row, translation_group: null } : row));
      return { error: null };
    });
    expect(await unlinkTranslation({}, form({ workId: C }))).toEqual({ done: "Link removed." });
    expect(rpc).toHaveBeenCalledWith("unlink_translation", { p_work: C });
    const tags = updateTag.mock.calls.map(([tag]) => tag);
    expect(tags).toContain(`work:${C}`);
    expect(tags).toContain(`work:${A}`);
    expect(tags).toContain(`work:${B}`);
    expect(tags).toContain("catalogue");
  });

  it("explains a concurrent change", async () => {
    rpcError = { code: "PT409", message: "changed" };
    expect(await unlinkTranslation({}, form({ workId: A }))).toEqual({
      error: "The link changed in another window. Reload the page and try again.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });
});
