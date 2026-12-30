import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { destinationOf } from "@/features/elsewhere/destinations";

vi.mock("server-only", () => ({}));
/** Whether Supabase confirms the session for this request. */
const session = vi.hoisted(() => ({ valid: false, age: false }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () =>
        session.valid
          ? { data: { user: { id: "reader", email: "reader@example.org" } }, error: null }
          : { data: { user: null }, error: new Error("no session") },
    },
    rpc: () => ({ maybeSingle: async () => ({ data: { age: session.age } }) }),
  }),
}));

import { GET } from "./route";

/** Made up; the author's own addresses are private settings and are written nowhere. */
const SETTINGS = {
  SOCIAL_FACEBOOK_URL: "https://www.facebook.com/share/1PlaceHolder/",
  SOCIAL_X_URL: "https://x.com/placeholder_x",
  SOCIAL_WHATSAPP_URL: "https://www.whatsapp.com/channel/0000PlaceholderChannel",
  SOCIAL_INSTAGRAM_URL: "https://www.instagram.com/placeholder.ig/",
};
const NETWORKS = [
  ["facebook", SETTINGS.SOCIAL_FACEBOOK_URL],
  ["x", SETTINGS.SOCIAL_X_URL],
  ["whatsapp", SETTINGS.SOCIAL_WHATSAPP_URL],
  ["instagram", SETTINGS.SOCIAL_INSTAGRAM_URL],
] as const;

const go = (network: string, query = "", headers: Record<string, string> = {}) =>
  GET(new NextRequest(`http://localhost:3000/go/${network}${query}`, { headers }), {
    params: Promise.resolve({ network }),
  });

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  for (const [key, value] of Object.entries(SETTINGS)) vi.stubEnv(key, value);
  session.valid = false;
  session.age = false;
});

describe("/go/<network>", () => {
  it("asks an account without a declared age for that first, and says no address", async () => {
    session.valid = true;
    session.age = true;
    const response = await go("x", "?lang=en");
    expect(response.headers.get("location")).toBe("/en/account/terms");
    expect(await response.text()).toBe("");
  });

  it("sends a signed-in reader to the configured address, in an answer nobody keeps", async () => {
    session.valid = true;
    for (const [network, address] of NETWORKS) {
      const answer = await go(network, "?lang=en", { "sec-fetch-dest": "document" });
      expect(answer.status).toBe(303);
      expect(answer.headers.get("location")).toBe(address);
      expect(answer.headers.get("cache-control")).toMatch(/private.*no-store/);
      expect(answer.headers.get("referrer-policy")).toBe("no-referrer");
      expect(answer.headers.get("vary")).toBe("Cookie");
    }
  });

  it("sends a guest to the prompt in their language, and says no address anywhere", async () => {
    for (const [network, address] of NETWORKS) {
      for (const [query, lang] of [
        ["?lang=en", "en"],
        ["?lang=ne", "ne"],
        ["", "ne"],
        ["?lang=//example.org", "ne"],
      ] as const) {
        const answer = await go(network, query);
        expect(answer.status).toBe(303);
        expect(answer.headers.get("location")).toBe(`/${lang}/go/${network}`);
        expect(answer.headers.get("cache-control")).toMatch(/private.*no-store/);
        expect(JSON.stringify([...answer.headers]) + (await answer.text())).not.toContain(
          new URL(address).host,
        );
      }
    }
  });

  it("knows four names only, and takes no address from the request", async () => {
    session.valid = true;
    for (const name of ["linkedin", "Facebook", "https://example.org", "__proto__", "toString", ""])
      expect((await go(encodeURIComponent(name) || "%20")).status, name).toBe(404);
    for (const query of ["?to=https://example.org", "?url=//example.org", "?next=https://a.org"]) {
      const answer = await go("x", query);
      expect(answer.headers.get("location")).toBe(SETTINGS.SOCIAL_X_URL);
    }
  });

  it("answers only a page being opened, not a frame, a picture or a script", async () => {
    session.valid = true;
    for (const purpose of ["empty", "iframe", "image", "script"]) {
      const answer = await go("x", "", { "sec-fetch-dest": purpose });
      expect(answer.status).toBe(204);
      expect(answer.headers.get("location")).toBeNull();
    }
  });

  it("stays on this site while an address is missing or wrong", async () => {
    session.valid = true;
    vi.stubEnv("SOCIAL_X_URL", "");
    expect((await go("x", "?lang=en")).headers.get("location")).toBe("/en/go/x");
  });
});

describe("the four addresses", () => {
  it("are accepted only in the exact form of their own service", () => {
    for (const [network, address] of NETWORKS) {
      expect(destinationOf(network, SETTINGS)).toBe(address);
      expect(destinationOf(network, {})).toBeNull();
    }
    for (const [setting, network, wrong] of [
      ["SOCIAL_WHATSAPP_URL", "whatsapp", "https://wa.me/0000000000"],
      ["SOCIAL_WHATSAPP_URL", "whatsapp", "https://api.whatsapp.com/send?phone=0000000000"],
      ["SOCIAL_WHATSAPP_URL", "whatsapp", "https://chat.whatsapp.com/0000Placeholder"],
      ["SOCIAL_X_URL", "x", "http://x.com/placeholder"],
      ["SOCIAL_X_URL", "x", "https://x.com.example.org/placeholder"],
      ["SOCIAL_X_URL", "x", "https://x.com@example.org/placeholder"],
      ["SOCIAL_X_URL", "x", "https://x.com/placeholder?to=https://example.org"],
      ["SOCIAL_X_URL", "x", "https://x.com/placeholder\nX-Header: 1"],
      ["SOCIAL_FACEBOOK_URL", "facebook", "https://www.facebook.com/l.php?u=https://example.org"],
      ["SOCIAL_FACEBOOK_URL", "facebook", "javascript:alert(1)"],
      ["SOCIAL_INSTAGRAM_URL", "instagram", "https://x.com/placeholder"],
    ] as const) {
      expect(destinationOf(network, { [setting]: wrong }), wrong).toBeNull();
    }
  });
});
