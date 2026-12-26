import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyCounts } from "./kinds";

/*
 * Who reacted (owner, 2026-12-27): only for signed-in readers, a page at a time, and nothing but
 * the name, the reaction and its own number leaves the server. The database's own rules are
 * tested in supabase/tests/200_reaction_names.test.sql and e2e-auth/engagement.spec.ts.
 */
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
vi.mock("@/lib/auth/claims", () => ({ viewerFromClaims: (claims: unknown) => claims }));
vi.mock("@/lib/supabase/public", () => ({ createSupabasePublicClient: vi.fn() }));

let claims: object | null = { userId: "reader" };
let answer: { data: object[] | null; error: { code: string } | null } = { data: [], error: null };
let totals: object | null = null;
const calls: object[] = [];
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    const table = {
      select: () => table,
      eq: () => table,
      maybeSingle: async () => ({ data: totals, error: null }),
    };
    return {
      auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
      rpc: async (name: string, args: object) => {
        calls.push({ name, ...args });
        return answer;
      },
      from: () => table,
    };
  },
}));

const { listReactions } = await import("./people");
const workId = "11111111-1111-4111-8111-111111111111";
const ref = (n: number) => `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`;
const row = (n: number, more: object = {}) => ({
  ref: ref(n),
  display_name: `Placeholder ${n}`,
  has_picture: false,
  kind: "loved",
  ...more,
});

beforeEach(() => {
  claims = { userId: "reader" };
  answer = { data: [], error: null };
  totals = { loved: 2, beautiful: 1 };
  calls.length = 0;
});

describe("listReactions", () => {
  it("asks nothing of the database for a visitor or a malformed request", async () => {
    claims = null;
    expect(await listReactions({ workId, kind: null, after: [] })).toEqual({
      ok: false,
      error: "signIn",
    });
    claims = { userId: "reader" };
    for (const input of [
      null,
      { workId: "1", kind: null, after: [] },
      { workId, kind: "angry", after: [] },
      { workId, kind: null, after: ["1"] },
      { workId, kind: null, after: Array.from({ length: 21 }, (_, n) => ref(n)) },
    ]) {
      expect(await listReactions(input)).toEqual({ ok: false, error: "failed" });
    }
    expect(calls).toEqual([]);
  });

  it("gives the name, its first letter, whether there is a picture, the reaction and the totals", async () => {
    answer = {
      data: [row(1, { has_picture: true }), row(2, { kind: "beautiful", user_id: "never" })],
      error: null,
    };
    expect(await listReactions({ workId, kind: null, after: [] })).toEqual({
      ok: true,
      people: [
        { ref: ref(1), name: "Placeholder 1", initial: "P", picture: true, kind: "loved" },
        { ref: ref(2), name: "Placeholder 2", initial: "P", picture: false, kind: "beautiful" },
      ],
      more: false,
      counts: { ...emptyCounts(), loved: 2, beautiful: 1 },
    });
    expect(calls).toEqual([{ name: "work_reactions", p_work_id: workId }]);
  });

  it("shows twenty and says whether there are more; the next page follows them", async () => {
    answer = { data: Array.from({ length: 21 }, (_, n) => row(n)), error: null };
    const page = await listReactions({ workId, kind: "loved", after: [ref(99)] });
    expect(page.ok && page.people).toHaveLength(20);
    expect(page.ok && page.more).toBe(true);
    expect(calls).toEqual([
      { name: "work_reactions", p_work_id: workId, p_kind: "loved", p_after: [ref(99)] },
    ]);
  });

  it("tells a database without the list from any other fault", async () => {
    answer = { data: null, error: { code: "PGRST202" } };
    expect(await listReactions({ workId, kind: null, after: [] })).toEqual({
      ok: false,
      error: "unavailable",
    });
    answer = { data: null, error: { code: "XX000" } };
    expect(await listReactions({ workId, kind: null, after: [] })).toEqual({
      ok: false,
      error: "failed",
    });
  });
});
