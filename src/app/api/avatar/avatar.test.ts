import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for readers' pictures (P7-7 B): the address names "my own" or a comment, never an
 * account; whatever cannot be shown gives one and the same answer; and the stored file's address
 * never leaves the server. Row security itself is tested in supabase/tests and e2e-auth.
 */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  hasSupabaseEnv: () => true,
  readPublicEnv: () => ({ NEXT_PUBLIC_SUPABASE_URL: "http://storage.invalid" }),
}));

const ACCOUNT = "77777777-7777-4777-8777-777777777777";
const COMMENT = "11111111-1111-4111-8111-111111111111";
const PATH = `${ACCOUNT}/avatar.webp`;

let viewer: { userId: string; isAdmin: boolean } | null = null;
vi.mock("@/lib/auth/session", () => ({ getViewer: async () => viewer }));

type Row = { avatar_path?: string | null; profiles?: { avatar_path: string | null } | null } | null;
let asVisitor: Row = null;
let asReader: Row = null;
/** What the database answers for a reaction: the path, or null for "not for you". */
let ofReaction: string | null = null;
const asked: string[] = [];
const client = (name: string, row: () => Row) => {
  const builder = {
    from: () => builder,
    select: () => builder,
    eq: () => builder,
    maybeSingle: async () => {
      asked.push(name);
      return { data: row() };
    },
  };
  return builder;
};
vi.mock("@/lib/supabase/public", () => ({
  createSupabasePublicClient: () => client("visitor", () => asVisitor),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    ...client("reader", () => asReader),
    rpc: async (name: string, args: object) => {
      asked.push(`${name} ${JSON.stringify(args)}`);
      return { data: ofReaction };
    },
  }),
}));

const storage = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", storage);

const own = await import("./route");
const byComment = await import("./[comment]/route");
const byReaction = await import("./reaction/[ref]/route");

const request = (headers: Record<string, string> = {}) =>
  new Request("http://site.invalid/api/avatar", { headers });
const picture = (comment: string, headers?: Record<string, string>) =>
  byComment.GET(request(headers), { params: Promise.resolve({ comment }) });

beforeEach(() => {
  viewer = null;
  asVisitor = null;
  asReader = null;
  ofReaction = null;
  asked.length = 0;
  storage.mockReset();
  storage.mockImplementation(
    async () => new Response("bytes", { headers: { ETag: '"v1"', "Content-Type": "text/html" } }),
  );
});

describe("the picture of a reader who reacted", () => {
  const ask = (ref: string) => byReaction.GET(request(), { params: Promise.resolve({ ref }) });

  it("is asked for with the reader's own session, by the reaction's number", async () => {
    ofReaction = PATH;
    const response = await ask(COMMENT);
    expect(response.status).toBe(200);
    expect(asked).toEqual([`reaction_picture {"p_ref":"${COMMENT}"}`]);
    expect(response.headers.get("cache-control")).toBe("private, max-age=60, must-revalidate");
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(JSON.stringify([...response.headers])).not.toContain(ACCOUNT);
  });

  it("gives one answer without access, without a picture and for a bad address", async () => {
    for (const response of [await ask(COMMENT), await ask("../secret")]) {
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    expect(asked).toHaveLength(1);
    expect(storage).not.toHaveBeenCalled();
  });
});

describe("a comment author's picture", () => {
  it("is found with the visitor's rights first, and says nothing about the account", async () => {
    asVisitor = { profiles: { avatar_path: PATH } };
    const response = await picture(COMMENT);
    expect(response.status).toBe(200);
    expect(asked).toEqual(["visitor"]);
    expect(response.headers.get("cache-control")).toBe("private, max-age=60, must-revalidate");
    // Always the one stored type, whatever storage says, and nothing in it may run.
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toContain("sandbox");
    expect(JSON.stringify([...response.headers])).not.toContain(ACCOUNT);
  });

  it("on a protected work is found with the reader's own session", async () => {
    asReader = { profiles: { avatar_path: PATH } };
    expect((await picture(COMMENT)).status).toBe(200);
    expect(asked).toEqual(["visitor", "reader"]);
  });

  it("gives one answer for no comment, a hidden one, one without a picture and a bad address", async () => {
    const answers = [await picture(COMMENT), await picture("../secret"), await picture(ACCOUNT)];
    asVisitor = { profiles: { avatar_path: null } };
    answers.push(await picture(COMMENT));
    asVisitor = { profiles: { avatar_path: PATH } };
    storage.mockResolvedValueOnce(new Response("not found", { status: 400 }));
    answers.push(await picture(COMMENT));
    storage.mockRejectedValueOnce(new Error(`offline ${PATH}`));
    answers.push(await picture(COMMENT));
    for (const answer of answers) {
      expect(answer.status).toBe(404);
      expect(answer.headers.get("cache-control")).toBe("no-store");
      expect(await answer.text()).toBe("");
    }
  });

  it("is not sent again when the browser still has it", async () => {
    asVisitor = { profiles: { avatar_path: PATH } };
    storage.mockResolvedValueOnce(new Response(null, { status: 304, headers: { ETag: '"v1"' } }));
    const response = await picture(COMMENT, { "if-none-match": '"v1"' });
    expect(response.status).toBe(304);
    expect(storage.mock.calls[0]?.[1]?.headers).toEqual({ "If-None-Match": '"v1"' });
  });
});

describe("the reader's own picture", () => {
  it("needs a reader's session: a visitor and an administrator get nothing", async () => {
    asReader = { avatar_path: PATH };
    expect((await own.GET(request())).status).toBe(404);
    viewer = { userId: ACCOUNT, isAdmin: true };
    expect((await own.GET(request())).status).toBe(404);
    expect(storage).not.toHaveBeenCalled();
  });

  it("is private and checked on every view", async () => {
    viewer = { userId: ACCOUNT, isAdmin: false };
    asReader = { avatar_path: PATH };
    const response = await own.GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
    asReader = { avatar_path: null };
    expect((await own.GET(request())).status).toBe(404);
  });
});
