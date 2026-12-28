import { beforeEach, expect, it, vi } from "vitest";

const rpc = vi.fn();
let viewer: { isAdmin: boolean } | null = { isAdmin: false };
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`to ${to}`);
  },
}));
vi.mock("@/lib/auth/session", () => ({ getViewer: async () => viewer }));
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc }) }));
const { acceptTerms } = await import("./actions");

const form = (version: string, locale = "en") => {
  const data = new FormData();
  data.set("version", version);
  data.set("locale", locale);
  return data;
};
beforeEach(() => {
  vi.clearAllMocks();
  viewer = { isAdmin: false };
  rpc.mockResolvedValue({ error: null });
});

it("records the version that was shown, and nothing else", async () => {
  expect(await acceptTerms({}, form("2.0"))).toEqual({ ok: true });
  expect(rpc).toHaveBeenCalledExactlyOnceWith("accept_terms", { p_version: "2.0" });
});

it("says so when another version applies by now", async () => {
  rpc.mockResolvedValue({ error: { code: "PT409" } });
  expect(await acceptTerms({}, form("2.0"))).toEqual({ problem: "changed" });
  rpc.mockResolvedValue({ error: { code: "XX000" } });
  expect(await acceptTerms({}, form("2.0"))).toEqual({ problem: "failed" });
});

it("needs a reader's session and a real version number", async () => {
  expect(await acceptTerms({}, form("two"))).toEqual({ problem: "failed" });
  viewer = null;
  await expect(acceptTerms({}, form("2.0", "ne"))).rejects.toThrow("to /ne/account/sign-in");
  viewer = { isAdmin: true };
  await expect(acceptTerms({}, form("2.0"))).rejects.toThrow("sign-in");
  expect(rpc).not.toHaveBeenCalled();
});
