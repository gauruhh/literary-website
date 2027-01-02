import { beforeEach, describe, expect, it, vi } from "vitest";

/* What the author records about their own copies; the rules are the database's (pgTAP 290). */
vi.mock("next/cache", () => ({ refresh: () => undefined }));
const rpc = vi.fn<(name: string, args: object) => Promise<{ error: { code: string } | null }>>();
let signedIn = true;
vi.mock("@/lib/auth/studio", () => ({
  SESSION_EXPIRED: "ended",
  studioClient: async () => (signedIn ? { rpc } : null),
}));
const { copyGone, noteCopy } = await import("./actions");
const ID = "11111111-1111-4111-8111-111111111111";
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
beforeEach(() => {
  vi.clearAllMocks();
  signedIn = true;
  rpc.mockResolvedValue({ error: null });
});

describe("own backup copies", () => {
  it("are recorded by the administrator only", async () => {
    signedIn = false;
    expect(await noteCopy({}, form({ made: "2027-01-05", checked: "yes" }))).toEqual({
      error: "ended",
    });
    expect(await copyGone({}, form({ id: ID }))).toEqual({ error: "ended" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("need a day and the confirmation that they were checked", async () => {
    expect(await noteCopy({}, form({ made: "2027-01-05" }))).toHaveProperty("error");
    expect(await noteCopy({}, form({ made: "soon", checked: "yes" }))).toHaveProperty("error");
    expect(rpc).not.toHaveBeenCalled();
    expect(await noteCopy({}, form({ made: "2027-01-05", checked: "yes" }))).toHaveProperty("done");
    expect(rpc).toHaveBeenCalledWith("note_copy", { p_made_at: "2027-01-05T00:00:00Z" });
  });

  it("the newest one stays on the list", async () => {
    rpc.mockResolvedValue({ error: { code: "PT409" } });
    expect((await copyGone({}, form({ id: ID }))).error).toMatch(/newest working copy/);
  });
});
