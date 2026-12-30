import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Deleting an account (the owner's design 08, 2026-12-28): what happens in which order, and that
 * every answer says only what is known. "Nothing was deleted" may never follow a step that
 * removed something, or an answer that was lost. A fabricated reader, no database.
 */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
const recordDeletion = vi.fn(async () => "recorded");
vi.mock("@/lib/recovery/notes", () => ({ recordDeletion }));
const steps: string[] = [];
vi.mock("next/cache", () => ({
  refresh: vi.fn(),
  updateTag: (tag: string) => steps.push(`expire ${tag}`),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`to ${to}`);
  },
}));
const READER = "77777777-7777-4777-8777-777777777777";
let viewer: { userId: string; isAdmin: boolean } | null;
vi.mock("@/lib/auth/claims", () => ({ viewerFromClaims: () => viewer }));

type Refusal = { status?: number; code?: string } | null;
const REFUSED: Refusal = { status: 400, code: "invalid_credentials" };
const LOST: Refusal = { status: 0 };
let world: {
  users: Refusal[];
  password: Refusal;
  works: Refusal;
  picture: Refusal;
  account: Refusal;
};
const signInWithPassword = vi.fn(async (given: { email: string; password: string }) => {
  steps.push(given.password === "" ? "no password" : "password");
  return world.password
    ? { data: { user: null }, error: world.password }
    : { data: { user: { id: READER } }, error: null };
});
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getClaims: async () => ({ data: { claims: {} } }),
      getUser: async () => {
        const error = world.users.shift() ?? null;
        return error
          ? { data: { user: null }, error }
          : { data: { user: { id: READER, email: "reader@example.org" } }, error: null };
      },
      signInWithPassword,
      signOut: async (how: { scope: string }) => steps.push(`sign out ${how.scope}`),
    },
    from: (table: string) => ({
      select: () => ({
        eq: async (column: string, id: string) => {
          expect([column, id]).toEqual(["user_id", READER]);
          steps.push(`read ${table}`);
          return world.works
            ? { data: null, error: world.works }
            : { data: [{ work_id: table === "comments" ? "one" : "two" }], error: null };
        },
      }),
    }),
    storage: {
      from: (bucket: string) => ({
        remove: async (paths: string[]) => {
          expect(paths.every((path) => path.startsWith(`${READER}/`))).toBe(true);
          steps.push(`remove ${bucket}`);
          return { error: world.picture };
        },
      }),
    },
    rpc: async (name: string, given?: object) => {
      expect(given).toBeUndefined();
      steps.push(name);
      return { error: world.account };
    },
  }),
}));

const { deleteAccount } = await import("./profile-actions");
const press = (password = "Placeholder12") => {
  const data = new FormData();
  data.set("locale", "en");
  data.set("password", password);
  return deleteAccount({}, data);
};
const removed = () => steps.filter((step) => /remove|delete/.test(step));

beforeEach(() => {
  vi.clearAllMocks();
  steps.length = 0;
  viewer = { userId: READER, isAdmin: false };
  world = { users: [], password: null, works: null, picture: null, account: null };
});

describe("deleteAccount", () => {
  it("removes the picture, then the account, then what is left in caches and cookies", async () => {
    await expect(press()).rejects.toThrow("to /en#account-deleted");
    expect(steps.slice(0, 5)).toEqual([
      "password",
      "read comments",
      "read reactions",
      "remove avatars",
      "delete_own_account",
    ]);
    expect(steps.slice(5, -1)).toHaveLength(2);
    expect(steps.at(-1)).toBe("sign out local");
    // The address comes from the session, never from the form.
    expect(signInWithPassword.mock.calls[0]![0].email).toBe("reader@example.org");
  });

  // RECOVER-03: asked only after the account is gone, and only the words depend on the answer.
  it("says when it is not recorded in the recovery system yet, and nothing where there is none", async () => {
    for (const [answer, to] of [
      ["recorded", "to /en#account-deleted"],
      ["off", "to /en#account-deleted"],
      ["late", "to /en#account-deleted-late"],
    ] as const) {
      steps.length = 0;
      recordDeletion.mockImplementationOnce(async () => {
        steps.push("record");
        return answer;
      });
      await expect(press()).rejects.toThrow(new RegExp(`${to}$`));
      expect(steps.indexOf("record")).toBeGreaterThan(steps.indexOf("delete_own_account"));
      expect(steps.at(-1)).toBe("sign out local");
    }
    recordDeletion.mockClear();
    world.account = { status: 500 };
    expect(await press()).toEqual({ message: "deletePartly" });
    expect(recordDeletion).not.toHaveBeenCalled();
  });

  it("a wrong password, too many tries and a fault each say so, and remove nothing", async () => {
    world.password = REFUSED;
    expect(await press()).toEqual({ message: "deletePasswordWrong" });
    world.password = { status: 429, code: "over_request_rate_limit" };
    expect(await press()).toEqual({ message: "deleteLimited" });
    for (const fault of [LOST, { status: 500 }, {}]) {
      world.password = fault;
      expect(await press()).toEqual({ message: "deleteNotDone" });
    }
    world.password = null;
    world.works = { status: 500 };
    expect(await press()).toEqual({ message: "deleteNotDone" });
    expect(await press("")).toEqual({ message: "invalidInput" });
    expect(removed()).toEqual([]);
  });

  it("an ended session goes to sign-in; an answer that did not come does not", async () => {
    viewer = null;
    await expect(press()).rejects.toThrow("to /en/account/sign-in");
    viewer = { userId: READER, isAdmin: true };
    await expect(press()).rejects.toThrow("to /en/account/sign-in");
    viewer = { userId: READER, isAdmin: false };
    world.users = [{ status: 403 }];
    await expect(press()).rejects.toThrow("to /en/account/sign-in");
    world.users = [LOST];
    expect(await press()).toEqual({ message: "deleteNotDone" });
    expect(removed()).toEqual([]);
  });

  it("never says that nothing was deleted once the picture may be gone", async () => {
    world.picture = { status: 500 };
    expect(await press()).toEqual({ message: "deletePartly" });
    expect(removed()).toEqual(["remove avatars"]);
    world.picture = null;
    world.account = { status: 500 };
    // Auth still knows the reader: the account is there.
    expect(await press()).toEqual({ message: "deletePartly" });
  });

  it("asks again when the last answer is lost: gone, or not known", async () => {
    world.account = LOST;
    world.users = [null, { status: 403 }];
    await expect(press()).rejects.toThrow("to /en#account-deleted");
    steps.length = 0;
    world.users = [null, LOST];
    expect(await press()).toEqual({ message: "deleteUnknown" });
    expect(steps.some((step) => step.startsWith("sign out"))).toBe(false);
  });
});
