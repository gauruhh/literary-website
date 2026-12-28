import { beforeEach, describe, expect, it, vi } from "vitest";

/* The queue's caller: made-up rows, a provider that is only a function. Nothing is sent. */
vi.mock("server-only", () => ({}));
const env = {
  apiUrl: "https://mail.example.org/emails",
  apiKey: "test-key",
  from: "Gauruh <site@example.org>",
  to: "author@example.org",
};
const readContactEnv = vi.fn<() => typeof env | null>();
vi.mock("@/lib/env", () => ({ readContactEnv }));
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<unknown>>();
const site = vi.fn<() => object | null>();
vi.mock("@/lib/supabase/site", () => ({ createSupabaseSiteClient: site }));
const provider = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
vi.stubGlobal("fetch", provider);
const { deliverMail } = await import("./deliver");

const row = (id: string, extra: object = {}) => ({
  id,
  claim: `claim-${id}`,
  kind: "author_appeal",
  address: null,
  locale: null,
  detail: {},
  token: null,
  ...extra,
});
const queue: object[][] = [];
const finished = () =>
  rpc.mock.calls.filter(([name]) => name === "finish_mail").map(([, args]) => args.p_result);

beforeEach(() => {
  vi.clearAllMocks();
  queue.length = 0;
  readContactEnv.mockReturnValue(env);
  site.mockReturnValue({ rpc });
  rpc.mockImplementation(async (name) =>
    name === "claim_mail" ? { data: queue.shift() ?? [], error: null } : { error: null },
  );
  provider.mockImplementation(async () => new Response("{}"));
});

describe("deliverMail", () => {
  it("sends until the queue is empty and reports each row once", async () => {
    queue.push([row("1"), row("2")], [row("3")]);
    expect(await deliverMail()).toEqual({ sent: 3, later: 0, failed: 0 });
    expect(provider).toHaveBeenCalledTimes(3);
    const { headers, body } = provider.mock.calls[0]![1];
    expect(headers).toMatchObject({ "Idempotency-Key": "1", Authorization: "Bearer test-key" });
    expect(JSON.parse(body as string)).toMatchObject({ to: [env.to], from: env.from });
    expect(rpc).toHaveBeenCalledWith("finish_mail", {
      p_id: "1",
      p_claim: "claim-1",
      p_result: "sent",
    });
  });

  it("tries later after an outage or a wrong key, never after a refused letter", async () => {
    for (const [answer, result] of [
      [500, "retry"],
      [401, "retry"],
      [429, "retry"],
      [422, "refused"],
    ] as const) {
      queue.push([row("1")]);
      provider.mockResolvedValueOnce(new Response("{}", { status: answer }));
      await deliverMail();
      expect(finished().at(-1), String(answer)).toBe(result);
    }
    queue.push([row("1")]);
    provider.mockRejectedValueOnce(new Error("offline"));
    await deliverMail();
    expect(finished().at(-1)).toBe("retry");
  });

  it("takes a letter the provider already has as sent", async () => {
    queue.push([row("1")]);
    provider.mockResolvedValueOnce(
      new Response('{"name":"invalid_idempotent_request"}', { status: 409 }),
    );
    expect(await deliverMail()).toMatchObject({ sent: 1 });
  });

  it("refuses a row without an address or a letter, and goes on", async () => {
    queue.push([row("1", { kind: "support_reply" }), row("2", { kind: "unknown" }), row("3")]);
    expect(await deliverMail()).toEqual({ sent: 1, later: 0, failed: 2 });
  });

  it("asks for one row only when told so", async () => {
    queue.push([row("1")], [row("2")]);
    expect(await deliverMail({ only: "1" })).toMatchObject({ sent: 1 });
    expect(rpc.mock.calls[0]).toEqual(["claim_mail", { p_limit: 5, p_only: "1" }]);
    expect(queue).toHaveLength(1);
  });

  it("does nothing, and says so, while email is not set up", async () => {
    readContactEnv.mockReturnValue(null);
    expect(await deliverMail()).toBeNull();
    readContactEnv.mockReturnValue(env);
    site.mockReturnValue(null);
    expect(await deliverMail()).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
});
