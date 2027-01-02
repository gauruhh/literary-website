import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyCounts, REACTION_KINDS, type ReactionKind } from "./kinds";

/*
 * The reaction actions against a small stand-in for the table: one reaction per reader and
 * work, whatever the order in which parallel requests reach the database, with migration 19
 * (the insert itself replaces) and before it is applied. RLS, the limiter and the real trigger
 * are tested by pgTAP (190_one_reaction); the journeys by e2e-auth/engagement.spec.ts.
 */

const updateTag = vi.fn();
vi.mock("next/cache", () => ({
  updateTag: (tag: string) => updateTag(tag),
  cacheTag: () => {},
  cacheLife: () => {},
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
const recordDeletion = vi.fn(async () => "recorded");
vi.mock("@/lib/recovery/notes", () => ({ recordDeletion }));
vi.mock("@/lib/supabase/public", () => ({ createSupabasePublicClient: () => null }));

const READER = "44444444-4444-4444-8444-444444444444";
const OTHER = "55555555-5555-4555-8555-555555555555";
const workId = "11111111-1111-4111-8111-111111111111";
const otherWork = "22222222-2222-4222-8222-222222222222";

type Row = { work_id: string; user_id: string; kind: ReactionKind; at: number };
let rows: Row[] = [];
let clock = 0;
let signedIn = true;
/** Whether the database itself replaces (migration 19 applied). */
let migrated = false;
let refuse: { on: "insert" | "delete" | "select"; code: string } | null = null;
/** How long each request travels; replaced to interleave parallel ones. */
let travel = () => Promise.resolve();

function query(table: string) {
  let op: "select" | "insert" | "delete" = "select";
  let values: { work_id: string; kind: ReactionKind } | null = null;
  const filters: ((row: Row) => boolean)[] = [];
  const run = () => {
    if (table === "work_engagement") {
      const counts = emptyCounts();
      for (const row of rows) if (filters.every((f) => f(row))) counts[row.kind] += 1;
      return { data: counts, error: null };
    }
    if (refuse?.on === op) return { data: null, error: { code: refuse.code } };
    if (op === "insert") {
      const row = { ...values!, user_id: READER, at: ++clock };
      const same = (r: Row) => r.work_id === row.work_id && r.user_id === row.user_id;
      if (rows.some((r) => same(r) && r.kind === row.kind))
        return { data: null, error: { code: "23505" } };
      if (migrated) rows = rows.filter((r) => !same(r));
      rows.push(row);
      return { data: null, error: null };
    }
    const found = rows.filter((row) => filters.every((f) => f(row)));
    if (op === "delete") {
      // The reader's own rows only, whatever is asked for (RLS).
      rows = rows.filter((row) => !(found.includes(row) && row.user_id === READER));
      return { data: null, error: null };
    }
    return { data: [...found].sort((a, b) => b.at - a.at), error: null };
  };
  const builder = {
    select: () => builder,
    insert: (row: { work_id: string; kind: ReactionKind }) => (
      (op = "insert"),
      (values = row),
      builder
    ),
    delete: () => ((op = "delete"), builder),
    eq: (column: keyof Row, value: string) => (
      filters.push((row) => row[column] === value),
      builder
    ),
    in: (column: keyof Row, list: unknown[]) => (
      filters.push((row) => list.includes(row[column])),
      builder
    ),
    order: () => builder,
    maybeSingle: () => builder,
    then: (resolve: (value: unknown) => void, reject: (reason: unknown) => void) =>
      travel()
        .then(run)
        .then(async (answer) => (await travel(), answer))
        .then(resolve, reject),
  };
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: query,
    auth: { getClaims: async () => ({ data: signedIn ? { claims: { sub: READER } } : null }) },
  }),
}));
vi.mock("@/lib/auth/claims", () => ({
  viewerFromClaims: (claims: { sub: string }) => ({ userId: claims.sub }),
}));

const { reactionState, setReaction } = await import("./actions");

const mine = (work = workId) =>
  rows.filter((r) => r.user_id === READER && r.work_id === work).map((r) => r.kind);
const add = (kind: ReactionKind, user = READER, work = workId) =>
  rows.push({ work_id: work, user_id: user, kind, at: ++clock });

beforeEach(() => {
  vi.clearAllMocks();
  rows = [];
  clock = 0;
  signedIn = true;
  refuse = null;
  travel = () => Promise.resolve();
});

describe.each([
  ["before migration 19", false],
  ["with migration 19", true],
])("one reaction per reader and work, %s", (_name, applied) => {
  beforeEach(() => {
    migrated = applied;
  });

  it("a first, a changed and a removed reaction, with the totals after each", async () => {
    add("loved", OTHER);
    expect(await setReaction({ workId, kind: "loved" })).toEqual({
      ok: true,
      kinds: ["loved"],
      counts: { ...emptyCounts(), loved: 2 },
    });
    expect(await setReaction({ workId, kind: "beautiful" })).toEqual({
      ok: true,
      kinds: ["beautiful"],
      counts: { ...emptyCounts(), loved: 1, beautiful: 1 },
    });
    expect(mine()).toEqual(["beautiful"]);
    expect(await setReaction({ workId, kind: null })).toEqual({
      ok: true,
      kinds: [],
      counts: { ...emptyCounts(), loved: 1 },
    });
    expect(rows).toHaveLength(1);
    expect(new Set(updateTag.mock.calls.flat())).toEqual(new Set([`engagement:${workId}`]));
  });

  it("taken back but not recorded in the recovery system yet: done, and says so", async () => {
    add("loved");
    recordDeletion.mockResolvedValueOnce("late");
    expect(await setReaction({ workId, kind: null })).toEqual({
      ok: true,
      kinds: [],
      counts: emptyCounts(),
      late: true,
    });
    recordDeletion.mockClear();
    expect(await setReaction({ workId, kind: "loved" })).not.toHaveProperty("late");
    refuse = { on: "delete", code: "57014" };
    expect(await setReaction({ workId, kind: null })).toEqual({ ok: false, error: "failed" });
    expect(recordDeletion).not.toHaveBeenCalled();
  });

  it("the same reaction again holds, and touches no other work or reader", async () => {
    add("loved");
    add("beautiful", READER, otherWork);
    add("emotional", OTHER);
    expect(await setReaction({ workId, kind: "loved" })).toMatchObject({
      ok: true,
      kinds: ["loved"],
    });
    expect(mine(otherWork)).toEqual(["beautiful"]);
    expect(rows).toHaveLength(3);
  });

  it("several from before the rule: read newest first, one after the next choice", async () => {
    add("loved");
    add("beautiful");
    add("emotional");
    expect(await reactionState(workId)).toMatchObject({
      signedIn: true,
      kinds: ["emotional", "beautiful", "loved"],
    });
    expect(rows).toHaveLength(3);
    // Also when the choice is one of the old ones.
    expect(await setReaction({ workId, kind: "loved" })).toMatchObject({
      ok: true,
      kinds: ["loved"],
    });
    expect(mine()).toEqual(["loved"]);
  });

  it("parallel requests always end with exactly one, in 300 different orders", async () => {
    // A small repeatable generator: a failing order can be run again.
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    travel = async () => {
      for (let n = Math.floor(random() * 6); n > 0; n -= 1) await Promise.resolve();
    };
    for (let round = 0; round < 300; round += 1) {
      rows = [];
      if (round % 3 === 0) add("emotional");
      const wishes = [...REACTION_KINDS.slice(0, 4)].sort(() => random() - 0.5);
      await Promise.all(wishes.map((kind) => setReaction({ workId, kind })));
      expect(mine(), `round ${round}`).toHaveLength(1);
    }
  });
});

describe("refusals", () => {
  beforeEach(() => {
    migrated = false;
  });

  it("signed out: sign in first, nothing written", async () => {
    signedIn = false;
    expect(await setReaction({ workId, kind: "loved" })).toEqual({ ok: false, error: "signIn" });
    expect(await reactionState(workId)).toEqual({ signedIn: false, kinds: [], counts: null });
    expect(rows).toEqual([]);
  });

  it("an unknown reaction or work", async () => {
    expect(await setReaction({ workId, kind: "angry" })).toEqual({ ok: false, error: "failed" });
    expect(await setReaction({ workId: "x", kind: "loved" })).toEqual({
      ok: false,
      error: "failed",
    });
    expect(await reactionState("x")).toMatchObject({ signedIn: false });
    expect(rows).toEqual([]);
  });

  it("a refused change keeps the earlier reaction and expires nothing", async () => {
    add("loved");
    refuse = { on: "insert", code: "PT429" };
    expect(await setReaction({ workId, kind: "beautiful" })).toEqual({
      ok: false,
      error: "rateLimited",
    });
    refuse = { on: "insert", code: "42501" };
    expect(await setReaction({ workId, kind: "beautiful" })).toEqual({
      ok: false,
      error: "failed",
    });
    refuse = { on: "delete", code: "XX000" };
    expect(await setReaction({ workId, kind: null })).toEqual({ ok: false, error: "failed" });
    expect(mine()).toEqual(["loved"]);
    expect(updateTag).not.toHaveBeenCalled();
  });
});
