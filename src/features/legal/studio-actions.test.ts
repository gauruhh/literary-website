import { beforeEach, expect, it, vi } from "vitest";

/* Publishing a policy as the site sends it on; the rules are the database's (pgTAP 220). */
vi.mock("server-only", () => ({}));
const updateTag = vi.fn();
vi.mock("next/cache", () => ({ updateTag, refresh: () => undefined }));
const mailSoon = vi.fn();
vi.mock("@/lib/mail/soon", () => ({ mailSoon }));
const rpc = vi.fn<(name: string, args: Record<string, string>) => Promise<{ error: unknown }>>();
let signedIn = true;
vi.mock("@/lib/auth/studio", () => ({
  SESSION_EXPIRED: "ended",
  studioClient: async () => (signedIn ? { rpc } : null),
}));
const { publishPolicy, withdrawPolicy } = await import("./studio-actions");

const form = (values: Record<string, string>) => {
  const data = new FormData();
  const all = {
    policy: "terms",
    version: "2.0",
    change: "significant",
    effective: "2027-01-20",
    summaryEn: "Placeholder summary",
    summaryNe: "नमुना सारांश",
    urgent: "",
    ...values,
  };
  for (const [name, value] of Object.entries(all)) data.set(name, value);
  return data;
};
beforeEach(() => {
  vi.clearAllMocks();
  signedIn = true;
  rpc.mockResolvedValue({ error: null });
});

it("sends both languages from the site's own files, from midnight on the author's clock", async () => {
  expect((await publishPolicy({}, form({}))).done).toContain("Readers are being told");
  const [name, sent] = rpc.mock.calls[0]!;
  expect(name).toBe("publish_policy");
  expect(new Date(sent.p_effective_at!).toISOString()).toBe("2027-01-19T13:00:00.000Z");
  expect(sent.p_text_en!.length).toBeGreaterThan(500);
  expect(sent.p_text_ne).toMatch(/[ऀ-ॿ]/);
  expect(sent).not.toHaveProperty("p_urgent_reason");
  expect(mailSoon).toHaveBeenCalledOnce();
  expect(updateTag).toHaveBeenCalledOnce();
});

it("a small correction applies now and sends no email", async () => {
  await publishPolicy({}, form({ change: "minor", effective: "" }));
  const at = Date.parse(rpc.mock.calls[0]![1].p_effective_at!);
  expect(Math.abs(at - Date.now())).toBeLessThan(5000);
  expect(mailSoon).not.toHaveBeenCalled();
});

it("refuses what is incomplete before asking the database", async () => {
  for (const wrong of [
    { version: "2" },
    { summaryNe: " " },
    { urgent: "short" },
    { policy: "other" },
    { effective: "2027-02-31" },
  ] as Record<string, string>[]) {
    expect((await publishPolicy({}, form(wrong))).error).toBeTruthy();
  }
  expect(rpc).not.toHaveBeenCalled();
  signedIn = false;
  expect(await publishPolicy({}, form({}))).toEqual({ error: "ended" });
  expect(await withdrawPolicy({}, form({}))).toEqual({ error: "ended" });
});

it("explains a refusal, tells nobody and still shows the present state", async () => {
  rpc.mockResolvedValue({ error: { code: "23514" } });
  expect((await publishPolicy({}, form({}))).error).toContain("14 days");
  expect(mailSoon).not.toHaveBeenCalled();
  expect(updateTag).toHaveBeenCalledOnce();
  expect((await withdrawPolicy({}, form({}))).error).toContain("could not be withdrawn");
});
