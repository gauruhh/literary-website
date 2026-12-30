import { beforeEach, describe, expect, it, vi } from "vitest";

/* The author's decisions as the site sends them on; the rules are the database's (pgTAP 240). */
const updateTag = vi.fn();
vi.mock("next/cache", () => ({ updateTag, refresh: () => undefined }));
const mailSoon = vi.fn();
vi.mock("@/lib/mail/soon", () => ({ mailSoon, emailNote: () => "an email follows" }));
const recordSoon = vi.fn();
vi.mock("@/lib/recovery/notes", () => ({ recordSoon }));
const rpc = vi.fn<(name: string, args: object) => Promise<{ data?: unknown; error: unknown }>>();
const old: unknown[][] = [];
const from = (table: string) => {
  const call: unknown[] = [table];
  old.push(call);
  const chain: Record<string, unknown> = {};
  for (const method of ["update", "delete", "eq", "select"]) {
    chain[method] = (...args: unknown[]) => (call.push(method, ...args), chain);
  }
  chain.maybeSingle = async () => ({ data: { work_id: "w" }, error: null });
  chain.then = (resolve: (value: object) => unknown) => resolve({ error: null });
  return chain;
};
let signedIn = true;
vi.mock("@/lib/auth/studio", () => ({
  SESSION_EXPIRED: "ended",
  studioClient: async () => (signedIn ? { rpc, from } : null),
}));
const actions = await import("./actions");

const ID = "11111111-1111-4111-8111-111111111111";
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};

beforeEach(() => {
  vi.clearAllMocks();
  old.length = 0;
  signedIn = true;
  rpc.mockResolvedValue({ data: "w", error: null });
});

describe("moderation actions", () => {
  it("do nothing without the administrator", async () => {
    signedIn = false;
    for (const action of Object.values(actions)) {
      expect(await action({}, form({ id: ID }))).toEqual({ error: "ended" });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("judge a comment and draw its work's page anew", async () => {
    const done = await actions.judgeComment({}, form({ commentId: ID, verdict: "remove" }));
    expect(done.done).toContain("replies");
    expect(rpc).toHaveBeenCalledWith("moderate_comment", { p_comment_id: ID, p_action: "remove" });
    expect(updateTag).toHaveBeenCalledWith("engagement:w");
    expect(await actions.judgeComment({}, form({ commentId: ID, verdict: "burn" }))).toHaveProperty(
      "error",
    );
  });

  it("remove the replies too while the database is still the older one", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    await actions.judgeComment({}, form({ commentId: ID, verdict: "remove" }));
    expect(old).toEqual([
      ["comments", "delete", "eq", "parent_id", ID],
      ["comments", "delete", "eq", "id", ID, "select", "work_id"],
    ]);
  });

  it("decide only with a level, a category and a reason", async () => {
    const decision = { user: ID, level: "3", category: "spam", reason: "Placeholder reason" };
    expect(await actions.decideAccount({}, form(decision))).toHaveProperty("done");
    expect(rpc).toHaveBeenCalledWith("decide_account", {
      p_user_id: ID,
      p_level: 3,
      p_category: "spam",
      p_reason: "Placeholder reason",
    });
    expect(mailSoon).toHaveBeenCalledTimes(1);
    for (const wrong of [{ level: "6" }, { level: "0" }, { category: "" }, { reason: " " }]) {
      expect(
        await actions.decideAccount({}, form({ ...decision, ...wrong })),
        JSON.stringify(wrong),
      ).toHaveProperty("error");
    }
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("send a level only when something is reduced", async () => {
    await actions.changeDecision({}, form({ id: ID, how: "reduce", level: "2" }));
    expect(rpc).toHaveBeenLastCalledWith("change_decision", {
      p_id: ID,
      p_how: "reduce",
      p_level: 2,
    });
    const answer = { id: ID, answer: "Placeholder answer", level: "2" };
    await actions.answerAppeal({}, form({ ...answer, outcome: "upheld" }));
    expect(rpc.mock.lastCall![1]).not.toHaveProperty("p_level");
    await actions.answerAppeal({}, form({ ...answer, outcome: "reduced" }));
    expect(rpc.mock.lastCall![1]).toHaveProperty("p_level", 2);
  });

  it("say what went wrong, and send no email then", async () => {
    rpc.mockResolvedValue({ error: { code: "PT409" } });
    const { error } = await actions.reopenAppeal({}, form({ id: ID, note: "" }));
    expect(error).toContain("meanwhile");
    expect(mailSoon).not.toHaveBeenCalled();
  });
});
