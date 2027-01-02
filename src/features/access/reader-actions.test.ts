import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for entering a protected work's key (Phase 5 C7; P7-6 B): the reader returns to the
 * chapter they were opening, each answer has its own message, and the key never appears in an
 * address or in what comes back. The database's own checks are in pgTAP and
 * e2e-auth/protected-works.spec.ts. Fabricated values only.
 */
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh }));
class Redirect extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
let viewer: { isAdmin: boolean } | null = { isAdmin: false };
vi.mock("@/lib/auth/claims", () => ({ viewerFromClaims: () => viewer }));
let answer: { data: string | null; error: { code: string } | null };
const rpc = vi.fn(async () => answer);
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: {} } }) },
    rpc,
  }),
}));

const { redeemKey } = await import("./reader-actions");
const KEY = "Placeholder-key-42";
const enter = (extra: Record<string, string> = {}) => {
  const data = new FormData();
  const values = {
    locale: "en",
    workId: "77777777-7777-4777-8777-777777777777",
    slug: "placeholder",
    key: KEY,
    ...extra,
  };
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return redeemKey({}, data);
};
const target = async (extra?: Record<string, string>) => {
  const error = await enter(extra).then(
    () => null,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(Redirect);
  const { message } = error as Redirect;
  expect(message).not.toContain(KEY);
  return message;
};

beforeEach(() => {
  vi.clearAllMocks();
  viewer = { isAdmin: false };
  answer = { data: "granted", error: null };
});

describe("redeemKey", () => {
  it("opens the work, or the chapter the reader was on the way to", async () => {
    expect(await target()).toBe("/en/account/read/placeholder?unlocked=1");
    expect(await target({ locale: "ne", chapter: "c-2" })).toBe(
      "/ne/account/read/placeholder/c-2?unlocked=1",
    );
    expect(await target({ chapter: "" })).toBe("/en/account/read/placeholder?unlocked=1");
    // The browser forgets what it remembers from before the reader had access.
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("refuses a chapter that is not a plain address part, before asking the database", async () => {
    for (const chapter of ["../../admin", "//evil.example", "c 2", "c?key=1", "%2e%2e"]) {
      expect(await enter({ chapter }), chapter).toEqual({ message: "invalid" });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a reader whose session ended signs in first, then comes back to the chapter", async () => {
    viewer = null;
    expect(await target({ chapter: "c-2" })).toBe(
      "/en/account/sign-in?next=%2Fen%2Faccount%2Fread%2Fplaceholder%2Fc-2",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers each refusal with its own message and nothing else", async () => {
    const cases = [
      [{ data: "invalid", error: null }, "invalid"],
      [{ data: "unavailable", error: null }, "unavailable"],
      [{ data: null, error: { code: "PT429" } }, "tooMany"],
      [{ data: null, error: { code: "42501" } }, "confirmEmail"],
      [{ data: null, error: { code: "XX000" } }, "failed"],
    ] as const;
    for (const [given, message] of cases) {
      answer = given;
      expect(await enter()).toEqual({ message });
    }
    expect(refresh).not.toHaveBeenCalled();
  });
});
