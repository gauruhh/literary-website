import { beforeEach, describe, expect, it, vi } from "vitest";
import { readContactEnv } from "@/lib/env";
import { createLimiter } from "./limit";
import { contactSchema } from "./schema";

vi.mock("server-only", () => ({}));
const requestHeaders = vi.hoisted(() => new Headers());
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));

const READER = {
  id: "55555555-5555-4555-8555-555555555555",
  email: "reader@example.org",
  name: "Placeholder Reader",
};
/** The account Supabase confirms for the request; null: signed out, ended or unknown. */
const session = vi.hoisted(() => ({
  user: null as { id: string; email: string; name: string } | null,
  age: false,
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () =>
        session.user
          ? { data: { user: session.user }, error: null }
          : { data: { user: null }, error: new Error("no session") },
    },
    rpc: () => ({ maybeSingle: async () => ({ data: { age: session.age } }) }),
    from: () => {
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => ({ data: { display_name: session.user?.name ?? "" } }),
      };
      return builder;
    },
  }),
}));

const ENV = {
  CONTACT_API_URL: "https://mail.example.org/emails",
  CONTACT_API_KEY: "test-key",
  CONTACT_FROM: "Gauruh <site@example.org>",
  CONTACT_TO: "author@example.org",
};
const input = { locale: "en", name: "Reader", email: "reader@example.org", message: "Hello" };
/** What the form sends: no name, and the address only to compare. */
const sent = { locale: "en", account: READER.email, message: "Hello", website: "" };

describe("the contact settings", () => {
  it("need all four, and an https address", () => {
    expect(readContactEnv(ENV)).toMatchObject({ to: "author@example.org" });
    for (const key of Object.keys(ENV)) expect(readContactEnv({ ...ENV, [key]: "" })).toBeNull();
    expect(readContactEnv({ ...ENV, CONTACT_API_URL: "http://mail.example.org" })).toBeNull();
    expect(readContactEnv({ ...ENV, CONTACT_API_URL: "http://127.0.0.1:5" })).not.toBeNull();
    expect(readContactEnv({ ...ENV, CONTACT_FROM: "a@b.org\nBcc: c@d.org" })).toBeNull();
  });
});

describe("a contact message", () => {
  it("keeps the words as written and refuses what cannot be answered", () => {
    expect(contactSchema.parse({ ...input, message: "  एक\r\n\r\n  दुई " }).message).toBe(
      "  एक\n\n  दुई ",
    );
    for (const wrong of [
      { name: "" },
      { name: "Reader\nBcc: other@example.org" },
      { name: "x".repeat(101) },
      { email: "reader" },
      { email: "a@example.org, b@example.org" },
      { email: "a@example.org\r\nBcc: b@example.org" },
      { message: " \n " },
      { message: "x".repeat(5001) },
    ]) {
      expect(contactSchema.safeParse({ ...input, ...wrong }).success, JSON.stringify(wrong)).toBe(
        false,
      );
    }
  });
});

describe("the limit", () => {
  it("counts in a sliding window, per key, and never counts a refused attempt", () => {
    let time = 0;
    const limiter = createLimiter(() => time);
    const rule = { most: 2, within: 1000 };
    expect(limiter.allow([["a", rule]])).toBe(true);
    time = 500;
    expect(limiter.allow([["a", rule]])).toBe(true);
    expect(
      limiter.allow([
        ["a", rule],
        ["b", rule],
      ]),
    ).toBe(false);
    expect(limiter.allow([["b", rule]])).toBe(true);
    time = 1001;
    expect(limiter.allow([["a", rule]])).toBe(true);
    expect(limiter.allow([["a", rule]])).toBe(false);
  });
});

describe("sending", () => {
  const post = vi.fn<typeof fetch>();
  const logs = (["log", "info", "warn", "error"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(() => {}),
  );
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubGlobal("fetch", post.mockReset().mockResolvedValue(new Response("{}")));
    for (const [key, value] of Object.entries(ENV)) vi.stubEnv(key, value);
    vi.stubEnv("ANALYTICS_CLIENT_IP_HEADER", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    session.user = READER;
    session.age = false;
  });
  const submit = async (over: Record<string, string> = {}) => {
    const { sendMessage } = await import("./actions");
    const data = new FormData();
    for (const [key, value] of Object.entries({ ...sent, ...over })) {
      data.set(key, value);
    }
    return sendMessage({}, data);
  };

  it("asks for the age declaration first, gives the words back and sends nothing", async () => {
    session.age = true;
    expect(await submit()).toEqual({ answer: "age", message: "Hello" });
    expect(post).not.toHaveBeenCalled();
  });

  it("says sent only when the provider accepted it, and gives the words back otherwise", async () => {
    expect(await submit()).toEqual({ answer: "sent" });
    const [url, request] = post.mock.calls[0]!;
    expect(url).toBe(ENV.CONTACT_API_URL);
    expect(JSON.parse(String(request!.body))).toMatchObject({
      from: ENV.CONTACT_FROM,
      to: [ENV.CONTACT_TO],
      reply_to: READER.email,
      subject: `Gauruh: a message from ${READER.name}`,
    });
    post.mockResolvedValueOnce(new Response("no", { status: 422 }));
    expect(await submit()).toEqual({ answer: "failed", message: "Hello" });
    post.mockRejectedValueOnce(new Error("network"));
    expect(await submit()).toEqual({ answer: "failed", message: "Hello" });
    // Neither the message nor anything about it is ever logged.
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });

  it("is unavailable without settings, and answers a script like a person", async () => {
    vi.stubEnv("CONTACT_API_KEY", "");
    expect(await submit()).toEqual({ answer: "unavailable", message: "Hello" });
    expect(await submit({ website: "x" })).toEqual({ answer: "sent" });
    expect(await submit({ message: " " })).toEqual({ answer: "invalid", message: " " });
    expect(post).not.toHaveBeenCalled();
  });

  it("sends nothing for a guest or an ended session, and gives the words back", async () => {
    session.user = null;
    // Whatever the form claims, also with the trap filled in.
    const claims: Record<string, string>[] = [
      {},
      { name: "Admin", email: "admin@example.org" },
      { website: "x" },
    ];
    for (const claim of claims) {
      expect(await submit(claim)).toEqual({ answer: "signIn", message: "Hello" });
    }
    expect(post).not.toHaveBeenCalled();
  });

  it("writes in the account's own name, whatever the form says", async () => {
    expect(await submit({ name: "Somebody Else", email: "else@example.org" })).toEqual({
      answer: "sent",
    });
    const body = String(post.mock.calls[0]![1]!.body);
    expect(body).toContain(READER.name);
    expect(body).not.toMatch(/Somebody Else|else@example\.org/);
    // Signed in with another account meanwhile: first shown, then sent.
    session.user = { ...READER, id: READER.id.replace("55", "66"), email: "second@example.org" };
    expect(await submit()).toEqual({
      answer: "account",
      message: "Hello",
      reader: { name: READER.name, email: "second@example.org" },
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(await submit({ account: "second@example.org" })).toEqual({ answer: "sent" });
  });

  it("limits each reader to five messages an hour, whatever address the form names", async () => {
    for (let n = 0; n < 5; n += 1) expect(await submit()).toEqual({ answer: "sent" });
    expect(await submit()).toEqual({ answer: "limited", message: "Hello" });
    session.user = { ...READER, id: "66666666-6666-4666-8666-666666666666" };
    expect(await submit()).toEqual({ answer: "sent" });
  });

  it("limits by the visitor's address once the hosting platform's header is known", async () => {
    vi.stubEnv("ANALYTICS_CLIENT_IP_HEADER", "x-test-address");
    requestHeaders.set("x-test-address", "192.0.2.1");
    const as = (n: number) => (session.user = { ...READER, id: `reader-${n}` });
    for (let n = 0; n < 5; n += 1) {
      as(n);
      expect(await submit()).toEqual({ answer: "sent" });
    }
    as(6);
    expect(await submit()).toMatchObject({ answer: "limited" });
    requestHeaders.set("x-test-address", "192.0.2.2");
    as(7);
    expect(await submit()).toEqual({ answer: "sent" });
    requestHeaders.delete("x-test-address");
  });
});
