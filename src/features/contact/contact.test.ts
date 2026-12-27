import { beforeEach, describe, expect, it, vi } from "vitest";
import { readContactEnv } from "@/lib/env";
import { createLimiter } from "./limit";
import { contactSchema } from "./schema";

vi.mock("server-only", () => ({}));
const requestHeaders = vi.hoisted(() => new Headers());
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));

const ENV = {
  CONTACT_API_URL: "https://mail.example.org/emails",
  CONTACT_API_KEY: "test-key",
  CONTACT_FROM: "Gauruh <site@example.org>",
  CONTACT_TO: "author@example.org",
};
const input = { locale: "en", name: "Reader", email: "reader@example.org", message: "Hello" };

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
  });
  const submit = async (over: Record<string, string> = {}) => {
    const { sendMessage } = await import("./actions");
    const data = new FormData();
    for (const [key, value] of Object.entries({ ...input, website: "", ...over })) {
      data.set(key, value);
    }
    return sendMessage({}, data);
  };

  it("says sent only when the provider accepted it, and gives the words back otherwise", async () => {
    expect(await submit()).toEqual({ answer: "sent" });
    const [url, request] = post.mock.calls[0]!;
    expect(url).toBe(ENV.CONTACT_API_URL);
    expect(JSON.parse(String(request!.body))).toMatchObject({
      from: ENV.CONTACT_FROM,
      to: [ENV.CONTACT_TO],
      reply_to: input.email,
    });
    const values = { name: "Reader", email: input.email, message: "Hello" };
    post.mockResolvedValueOnce(new Response("no", { status: 422 }));
    expect(await submit()).toEqual({ answer: "failed", values });
    post.mockRejectedValueOnce(new Error("network"));
    expect(await submit()).toEqual({ answer: "failed", values });
    // Neither the message nor anything about it is ever logged.
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });

  it("is unavailable without settings, and answers a script like a person", async () => {
    vi.stubEnv("CONTACT_API_KEY", "");
    expect(await submit()).toMatchObject({ answer: "unavailable", values: { message: "Hello" } });
    expect(await submit({ website: "x" })).toEqual({ answer: "sent" });
    expect(await submit({ email: "no" })).toMatchObject({ answer: "invalid", fields: ["email"] });
    expect(post).not.toHaveBeenCalled();
  });

  it("limits by the visitor's address once the hosting platform's header is known", async () => {
    vi.stubEnv("ANALYTICS_CLIENT_IP_HEADER", "x-test-address");
    requestHeaders.set("x-test-address", "192.0.2.1");
    for (let n = 0; n < 5; n += 1) {
      expect(await submit({ email: `r${n}@example.org` })).toEqual({ answer: "sent" });
    }
    expect(await submit({ email: "r6@example.org" })).toMatchObject({ answer: "limited" });
    requestHeaders.set("x-test-address", "192.0.2.2");
    expect(await submit({ email: "r7@example.org" })).toEqual({ answer: "sent" });
    requestHeaders.delete("x-test-address");
  });
});
