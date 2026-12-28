import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Help & Support (owner, batch 4, 2026-12-28): open to everyone, private to the author, and it says
 * nothing about who has an account. Made-up people only; database and email are stand-ins (their own
 * rules: supabase/tests/250_support.test.sql).
 */
vi.mock("server-only", () => ({}));
const requestHeaders = vi.hoisted(() => new Headers());
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("@/lib/same-request", () => ({ keepAnswer: (answer: unknown) => answer }));
vi.mock("@/lib/env", () => ({
  hasSupabaseEnv: () => true,
  readClientIpHeader: () => "x-test-address",
  readServerKey: () => "placeholder-server-key",
}));
const deliverMail = vi.fn(async () => ({ sent: 1, later: 0, failed: 0 }) as object | null);
vi.mock("@/lib/mail/deliver", () => ({ deliverMail }));
vi.mock("@/lib/mail/soon", () => ({ mailSoon: () => undefined }));
const readPictures = vi.fn(async (): Promise<object[] | null | "busy"> => []);
const storePictures = vi.fn(async () => true);
vi.mock("@/features/support/files", () => ({
  readPictures,
  storePictures,
  announce: (pictures: object[]) => pictures,
}));
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<unknown>>();
let viewer: { isAdmin: boolean } | null = null;
vi.mock("@/lib/auth/claims", () => ({ viewerFromClaims: () => viewer }));
const asReader = {
  rpc,
  auth: { getClaims: async () => ({ data: viewer && { claims: {} } }) },
};
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => asReader }));
const site = vi.fn<() => object | null>(() => ({ rpc }));
vi.mock("@/lib/supabase/site", () => ({ createSupabaseSiteClient: site }));
const { sendHelpRequest } = await import("./actions");

const request = {
  locale: "en",
  category: "account",
  email: "reader@example.org",
  message: "Placeholder: I cannot sign in.",
  website: "",
};
const send = (extra: Record<string, string> = {}) => {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...request, ...extra })) form.set(name, value);
  return sendHelpRequest({}, form);
};
const REF = "GAU-2026-00125";
const answer = (data: object) => rpc.mockResolvedValueOnce({ data, error: null });

beforeEach(() => {
  vi.clearAllMocks();
  viewer = null;
  requestHeaders.set("x-test-address", "203.0.113.7");
  rpc.mockResolvedValue({ data: { outcome: "sent", ref: REF, mail: "m", files: [] }, error: null });
});

describe("a request for help", () => {
  it("is stored with its number; the network goes along as a fingerprint only", async () => {
    expect(await send()).toEqual({
      answer: "sent",
      reference: REF,
      mailed: true,
      picturesLost: false,
    });
    const [name, args] = rpc.mock.calls[0]!;
    expect(name).toBe("support_send");
    expect(args).toMatchObject({ p_category: "account", p_email: request.email, p_locale: "en" });
    expect(args.p_network).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(args)).not.toContain("203.0.113.7");
  });

  it("says that a confirmation was sent only when the provider has taken it", async () => {
    deliverMail.mockResolvedValueOnce({ sent: 0, later: 1, failed: 0 });
    expect(await send()).toMatchObject({ answer: "sent", mailed: false });
    deliverMail.mockResolvedValueOnce(null);
    expect(await send()).toMatchObject({ mailed: false });
  });

  it("needs no address from a reader, and sends none", async () => {
    viewer = { isAdmin: false };
    answer({ outcome: "sent", ref: REF, id: "i", files: [] });
    expect(await send({ email: "" })).toMatchObject({ answer: "sent", id: "i", reference: REF });
    expect(rpc.mock.calls[0]![1]).not.toHaveProperty("p_email");
    expect(rpc.mock.calls[0]![1]).not.toHaveProperty("p_network");
  });

  it("does not turn a reader whose session has ended into a guest", async () => {
    expect(await send({ reader: "1" })).toMatchObject({
      answer: "signIn",
      values: { message: request.message },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("names what is missing and gives back what was typed", async () => {
    expect(await send({ email: "no address" })).toMatchObject({
      answer: "invalid",
      fields: ["email"],
      values: { message: request.message },
    });
    expect(await send({ message: "  " })).toMatchObject({ fields: ["message"] });
    expect(await send({ message: "x".repeat(5001) })).toMatchObject({ fields: ["message"] });
    expect(await send({ category: "x" })).toMatchObject({ fields: ["category"] });
    expect(await send({ email: "a@example.org\r\nBcc: b@example.org" })).toMatchObject({
      fields: ["email"],
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers a script like everybody, without storing anything", async () => {
    expect(await send({ website: "x" })).toEqual({ answer: "sent" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("keeps the words when the database refuses or is not ready", async () => {
    for (const [code, expected] of [
      ["PT429", "limited"],
      ["PGRST202", "unavailable"],
      ["XX000", "failed"],
    ]) {
      rpc.mockResolvedValueOnce({ data: null, error: { code } });
      expect(await send(), code).toMatchObject({
        answer: expected,
        values: { message: request.message },
      });
    }
    site.mockReturnValueOnce(null);
    expect(await send()).toMatchObject({ answer: "unavailable" });
  });

  it("does not store a request whose pictures cannot be used, and says when one is lost", async () => {
    readPictures.mockResolvedValueOnce(null);
    expect(await send()).toMatchObject({
      answer: "pictures",
      values: { message: request.message },
    });
    expect(rpc).not.toHaveBeenCalled();
    storePictures.mockResolvedValueOnce(false);
    expect(await send()).toMatchObject({ answer: "sent", picturesLost: true });
  });

  it("passes on the same request, a needed confirmation, and an appeal that belongs elsewhere", async () => {
    answer({ outcome: "same", ref: REF });
    expect(await send()).toEqual({ answer: "same", reference: REF });
    answer({ outcome: "confirm", ref: REF, mail: "m" });
    expect(await send()).toMatchObject({ answer: "confirm" });
    answer({ outcome: "notice" });
    expect(await send()).toMatchObject({ answer: "notice", values: { message: request.message } });
  });

  it("is not for the author", async () => {
    viewer = { isAdmin: true };
    expect(await send()).toMatchObject({ answer: "author" });
  });
});
