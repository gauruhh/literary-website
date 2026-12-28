import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Help & Support (owner, decision 1, 2026-12-28): open to everyone, private to the author, and it
 * says nothing about who has an account. Made-up people and addresses; no mail leaves this test.
 */
vi.mock("server-only", () => ({}));
const requestHeaders = vi.hoisted(() => new Headers());
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
const ENV = {
  CONTACT_API_URL: "https://mail.example.org/emails",
  CONTACT_API_KEY: "test-key",
  CONTACT_FROM: "Gauruh <site@example.org>",
  CONTACT_TO: "author@example.org",
};
const request = {
  locale: "en",
  topic: "account",
  reason: "signIn",
  email: "reader@example.org",
  message: "Placeholder: I cannot sign in.",
  website: "",
};
const mail = vi.fn<(url: string, init: { body: string }) => Promise<Response>>();
let send: (extra?: Record<string, string>) => Promise<unknown>;
const lastMail = () => JSON.parse(mail.mock.calls.at(-1)![1].body) as Record<string, string>;

beforeEach(async () => {
  vi.resetModules();
  vi.unstubAllEnvs();
  for (const [name, value] of Object.entries(ENV)) vi.stubEnv(name, value);
  mail.mockReset().mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", mail);
  const { sendHelpRequest } = await import("./actions");
  send = (extra = {}) => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ ...request, ...extra })) form.set(name, value);
    return sendHelpRequest({}, form);
  };
});

describe("a request for help", () => {
  it("goes to the author alone, and a reply goes to the address given", async () => {
    expect(await send()).toEqual({ answer: "sent" });
    expect(mail).toHaveBeenCalledTimes(1);
    const { to, reply_to, subject, text } = lastMail();
    expect(to).toEqual([ENV.CONTACT_TO]);
    expect(reply_to).toBe(request.email);
    expect(subject).toBe("Gauruh help: Account access (Cannot sign in)");
    expect(text).toContain(request.message);
    // The author must not take the address for proof of an account.
    expect(text).toContain("It does not prove who wrote it");
  });

  it("asks for what its topic needs, and for nothing else", async () => {
    expect(await send({ topic: "copyright", reason: "owner" })).toMatchObject({
      answer: "invalid",
      fields: ["original", "page"],
      values: { message: request.message, email: request.email },
    });
    expect(
      await send({ topic: "copyright", reason: "owner", original: "Placeholder", page: "/en" }),
    ).toEqual({ answer: "sent" });
    expect(await send({ topic: "safety", reason: "threat" })).toEqual({ answer: "sent" });
    // A reason of another topic, and a topic nobody offers.
    expect(await send({ reason: "threat" })).toMatchObject({ fields: ["reason"] });
    expect(await send({ topic: "other" })).toMatchObject({ answer: "failed" });
  });

  it("keeps mail headers out of its fields", async () => {
    for (const extra of <Record<string, string>[]>[
      { email: "a@example.org\r\nBcc: b@example.org" },
      { email: "a@example.org, b@example.org" },
      { topic: "safety", reason: "threat", page: "x\nBcc: b@example.org" },
      { message: "  " },
      { message: "x".repeat(5001) },
    ]) {
      expect(await send(extra), JSON.stringify(extra).slice(0, 80)).toMatchObject({
        answer: "invalid",
      });
    }
    expect(mail).not.toHaveBeenCalled();
  });

  it("answers a script like everyone else, without sending", async () => {
    expect(await send({ website: "x" })).toEqual({ answer: "sent" });
    expect(mail).not.toHaveBeenCalled();
  });

  it("stops one address after three an hour, others go on", async () => {
    for (let i = 0; i < 3; i++) expect(await send()).toEqual({ answer: "sent" });
    expect(await send({ email: "READER@example.org" })).toMatchObject({
      answer: "limited",
      values: { message: request.message },
    });
    expect(await send({ email: "other@example.org" })).toEqual({ answer: "sent" });
  });

  it("gives the words back when nothing was sent", async () => {
    mail.mockImplementation(async () => new Response("no", { status: 500 }));
    expect(await send()).toMatchObject({
      answer: "failed",
      values: { message: request.message },
    });
    vi.stubEnv("CONTACT_TO", "");
    expect(await send()).toMatchObject({ answer: "unavailable" });
  });
});
