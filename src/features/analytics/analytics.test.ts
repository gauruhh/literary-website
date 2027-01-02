import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readAnalyticsEnv } from "@/lib/env";
import { beaconBody, mayCount, referrerHost, BEACON_MAX_BYTES } from "./beacon";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
const getClaims = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc, auth: { getClaims } }),
}));
const {
  clientAddress,
  countryOf,
  deviceOf,
  parseBeacon,
  readLimitedText,
  recordBeacon,
  screenRequest,
  visitorPrehash,
} = await import("./intake");

// Placeholder values only: a throwaway key, documentation addresses (RFC 5737 / 3849).
const KEY = "0f".repeat(32);
const ENV = { hashKey: KEY, clientIpHeader: "x-test-client-ip" };
const IP = "192.0.2.15";
const AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
const WORK = "a6000000-0000-4000-8000-0000000000b1";

function headers(extra: Record<string, string> = {}): Headers {
  return new Headers({
    host: "example.test",
    origin: "https://example.test",
    "sec-fetch-site": "same-origin",
    "user-agent": AGENT,
    "x-test-client-ip": IP,
    cookie: "cookie-choice=all",
    ...extra,
  });
}

function beaconRequest(body: string, extra: Record<string, string> = {}): Request {
  return new Request("https://example.test/v", { method: "POST", headers: headers(extra), body });
}

describe("beacon body (browser)", () => {
  it("carries only kind, language, target, event and a referring host", () => {
    const body = JSON.parse(
      beaconBody({ kind: "work", locale: "ne", work: WORK }, "view", "example.org"),
    );
    expect(body).toEqual({ e: "view", k: "work", l: "ne", w: WORK, r: "example.org" });
  });

  it("never sends a referrer with a read", () => {
    expect(
      JSON.parse(beaconBody({ kind: "work", locale: "en", work: WORK }, "read", "x.org")),
    ).toEqual({
      e: "read",
      k: "work",
      l: "en",
      w: WORK,
    });
  });

  it("keeps the largest possible body far under the intake limit", () => {
    const body = beaconBody(
      { kind: "collection", locale: "en", collection: WORK },
      "view",
      `${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(61)}`,
    );
    expect(new TextEncoder().encode(body).byteLength).toBeLessThan(BEACON_MAX_BYTES / 2);
  });

  it("reports another site's host only, never a path, query or this site", () => {
    expect(referrerHost("https://News.Example.org/a/b?q=secret#x", "example.test")).toBe(
      "news.example.org",
    );
    expect(referrerHost("https://example.test/ne/search?q=x", "example.test")).toBeUndefined();
    expect(referrerHost("", "example.test")).toBeUndefined();
    expect(referrerHost("android-app://com.example/", "example.test")).toBeUndefined();
    expect(referrerHost("not a url", "example.test")).toBeUndefined();
  });

  it("sends nothing with Global Privacy Control or Do Not Track (D1)", () => {
    const sendBeacon = () => true;
    expect(mayCount({ sendBeacon })).toBe(true);
    expect(mayCount({ sendBeacon, globalPrivacyControl: true })).toBe(false);
    expect(mayCount({ sendBeacon, doNotTrack: "1" })).toBe(false);
    expect(mayCount({ sendBeacon }, "1")).toBe(false);
    expect(mayCount({ sendBeacon, doNotTrack: "0" })).toBe(true);
    expect(mayCount({})).toBe(false);
  });
});

describe("intake screening (/v)", () => {
  it("accepts a same-origin browser request", () => {
    expect(screenRequest(headers())).toBeNull();
  });

  it.each<[string, Record<string, string>]>([
    ["another site", { "sec-fetch-site": "cross-site" }],
    ["another origin", { origin: "https://attacker.example" }],
    ["no origin", { origin: "" }],
  ])("ignores %s", (_, extra) => {
    const h = headers(extra);
    if (extra.origin === "") h.delete("origin");
    expect(screenRequest(h)).toBe("cross-site");
  });

  it("ignores prefetch and prerender", () => {
    expect(screenRequest(headers({ "sec-purpose": "prefetch" }))).toBe("prefetch");
    expect(screenRequest(headers({ purpose: "prefetch" }))).toBe("prefetch");
    expect(screenRequest(headers({ "sec-purpose": "prefetch;prerender" }))).toBe("prefetch");
  });

  it("counts nobody who has not agreed (owner, 2026-12-28)", () => {
    for (const cookie of ["", "cookie-choice=essential", "cookie-choice=yes", "theme-sync=dark"]) {
      expect(screenRequest(headers({ cookie }))).toBe("no-consent");
    }
    const none = headers();
    none.delete("cookie");
    expect(screenRequest(none)).toBe("no-consent");
  });

  it("ignores GPC and DNT (D1)", () => {
    expect(screenRequest(headers({ "sec-gpc": "1" }))).toBe("privacy-signal");
    expect(screenRequest(headers({ dnt: "1" }))).toBe("privacy-signal");
  });

  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0)",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/140.0 Safari/537.36",
    "Mozilla/5.0 (Linux) Chrome-Lighthouse",
    "facebookexternalhit/1.1",
    "curl/8.9.1",
    "python-requests/2.32",
    "",
  ])("ignores automated clients: %s", (agent) => {
    expect(screenRequest(headers({ "user-agent": agent }))).toBe("bot");
  });

  it("reads the address only from the configured header", () => {
    expect(clientAddress(headers(), "x-test-client-ip")).toBe(IP);
    expect(
      clientAddress(headers({ "x-test-client-ip": "198.51.100.7, 10.0.0.1" }), "x-test-client-ip"),
    ).toBe("198.51.100.7");
    expect(clientAddress(headers({ "x-test-client-ip": "2001:DB8::1" }), "x-test-client-ip")).toBe(
      "2001:db8::1",
    );
    expect(clientAddress(headers(), "x-forwarded-for")).toBeNull();
    expect(
      clientAddress(headers({ "x-test-client-ip": "<script>" }), "x-test-client-ip"),
    ).toBeNull();
    expect(clientAddress(headers({ "x-test-client-ip": "12345" }), "x-test-client-ip")).toBeNull();
  });
});

describe("pre-hash (A4)", () => {
  it("is a keyed HMAC-SHA-256 of address and agent, 64 hex characters", () => {
    const value = visitorPrehash(KEY, IP, AGENT);
    expect(value).toMatch(/^[0-9a-f]{64}$/);
    expect(value).toBe(
      createHmac("sha256", Buffer.from(KEY, "hex")).update(`${IP}\n${AGENT}`).digest("hex"),
    );
  });

  it("contains neither the address nor the agent, and changes with the key", () => {
    const value = visitorPrehash(KEY, IP, AGENT);
    expect(value).not.toContain(IP);
    expect(value).not.toContain("Mozilla");
    expect(visitorPrehash("1e".repeat(32), IP, AGENT)).not.toBe(value);
    expect(visitorPrehash(KEY, "192.0.2.16", AGENT)).not.toBe(value);
  });
});

describe("beacon validation", () => {
  it("accepts the shapes the browser sends", () => {
    expect(parseBeacon(beaconBody({ kind: "home", locale: "ne" }, "view"))).toEqual({
      e: "view",
      k: "home",
      l: "ne",
    });
    expect(
      parseBeacon(beaconBody({ kind: "reading", locale: "en", work: WORK }, "read")),
    ).not.toBeNull();
  });

  it.each([
    "",
    "not json",
    "[]",
    JSON.stringify({ e: "click", k: "home", l: "ne" }),
    JSON.stringify({ e: "view", k: "admin", l: "ne" }),
    JSON.stringify({ e: "view", k: "home", l: "fr" }),
    JSON.stringify({ e: "view", k: "work", l: "ne", w: "not-a-uuid" }),
    JSON.stringify({ e: "view", k: "search", l: "ne", q: "a search query" }),
    JSON.stringify({ e: "view", k: "home", l: "ne", user: "someone" }),
    JSON.stringify({ e: "view", k: "home", l: "ne", r: "x".repeat(254) }),
  ])("rejects %s", (text) => {
    expect(parseBeacon(text)).toBeNull();
  });

  it("stops reading a body over 1 KB", async () => {
    expect(
      await readLimitedText(beaconRequest("x".repeat(BEACON_MAX_BYTES)), BEACON_MAX_BYTES),
    ).toHaveLength(BEACON_MAX_BYTES);
    expect(
      await readLimitedText(beaconRequest("x".repeat(BEACON_MAX_BYTES + 1)), BEACON_MAX_BYTES),
    ).toBeNull();
  });
});

describe("country and device", () => {
  it.each([
    ["NP", "NP"],
    ["au", "AU"],
    ["XX", undefined],
    ["T1", undefined],
    ["Nepal", undefined],
    ["", undefined],
  ])("country %s", (value, expected) => {
    expect(countryOf(new Headers({ c: value }), "c")).toBe(expected);
  });

  const mac =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15";
  it.each([
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148", true, "phone"],
    ["Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140.0 Mobile Safari/537.36", true, "phone"],
    ["Mozilla/5.0 (Linux; Android 15; SM-X710) Chrome/140.0 Safari/537.36", true, "tablet"],
    ["Mozilla/5.0 (iPad; CPU OS 12_0 like Mac OS X) Mobile/15E148", true, "tablet"],
    [mac, true, "tablet"],
    [mac, false, "desktop"],
    [AGENT, true, "desktop"],
  ])("device %s, touch %s", (agent, touch, expected) => {
    expect(deviceOf(agent, touch)).toBe(expected);
  });

  it("the browser says no more than that it has a touch screen", () => {
    const body = beaconBody({ kind: "home", locale: "en" }, "view", undefined, true);
    expect(JSON.parse(body)).toEqual({ e: "view", k: "home", l: "en", t: 1 });
    expect(parseBeacon(body)).not.toBeNull();
    expect(parseBeacon(body.replace("1}", '"Pixel"}'))).toBeNull();
  });
});

describe("environment (A8)", () => {
  it("needs both a 32-byte hex key and a header name; no fallback", () => {
    expect(readAnalyticsEnv({})).toBeNull();
    expect(readAnalyticsEnv({ ANALYTICS_HASH_KEY: KEY })).toBeNull();
    expect(
      readAnalyticsEnv({ ANALYTICS_HASH_KEY: "short", ANALYTICS_CLIENT_IP_HEADER: "x" }),
    ).toBeNull();
    expect(
      readAnalyticsEnv({ ANALYTICS_HASH_KEY: KEY, ANALYTICS_CLIENT_IP_HEADER: "X-Forwarded-For" }),
    ).toEqual({ hashKey: KEY, clientIpHeader: "x-forwarded-for" });
  });
});

describe("recordBeacon", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null });
    getClaims.mockReset().mockResolvedValue({ data: null });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_placeholder");
  });

  const view = beaconBody({ kind: "work", locale: "ne", work: WORK }, "view", "example.org");

  it("passes on only the pre-hash and the validated fields", async () => {
    expect(await recordBeacon(beaconRequest(view), ENV)).toBe("recorded");
    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, args] = rpc.mock.calls[0]!;
    expect(name).toBe("record_visit");
    expect(args).toEqual({
      p_prehash: visitorPrehash(KEY, IP, AGENT),
      p_event: "view",
      p_page_kind: "work",
      p_locale: "ne",
      p_work_id: WORK,
      p_collection_id: undefined,
      p_referrer_host: "example.org",
      p_country: undefined,
      p_device: "desktop",
    });
    const sent = JSON.stringify(args);
    expect(sent).not.toContain(IP);
    expect(sent).not.toContain("Mozilla");
  });

  it("adds the country only from the header the hosting names", async () => {
    const request = () => beaconRequest(view, { "x-test-country": "np" });
    await recordBeacon(request(), ENV);
    expect(rpc.mock.calls[0]![1].p_country).toBeUndefined();
    await recordBeacon(request(), { ...ENV, countryHeader: "x-test-country" });
    expect(rpc.mock.calls[1]![1].p_country).toBe("NP");
  });

  it("still counts where the database does not know country and device yet", async () => {
    rpc.mockResolvedValueOnce({ error: { code: "PGRST202" } });
    expect(await recordBeacon(beaconRequest(view), ENV)).toBe("recorded");
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[1]![1]).not.toHaveProperty("p_device");
  });

  it("counts nothing without the configuration", async () => {
    expect(await recordBeacon(beaconRequest(view), null)).toBe("unconfigured");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not count the administrator's own visits", async () => {
    getClaims.mockResolvedValue({
      data: {
        claims: {
          sub: "a6000000-0000-4000-8000-0000000000aa",
          role: "authenticated",
          aal: "aal1",
          user_role: "admin",
        },
      },
    });
    expect(await recordBeacon(beaconRequest(view), ENV)).toBe("administrator");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("counts a signed-in reader without passing on who they are", async () => {
    getClaims.mockResolvedValue({
      data: {
        claims: { sub: "a6000000-0000-4000-8000-0000000000a1", role: "authenticated", aal: "aal1" },
      },
    });
    expect(await recordBeacon(beaconRequest(view), ENV)).toBe("recorded");
    expect(JSON.stringify(rpc.mock.calls[0])).not.toContain("a6000000-0000-4000-8000-0000000000a1");
  });

  it.each([
    ["no address", { "x-test-client-ip": "" }, "no-address"],
    ["a bot", { "user-agent": "Googlebot/2.1" }, "bot"],
    ["DNT", { dnt: "1" }, "privacy-signal"],
    ["another site", { origin: "https://attacker.example" }, "cross-site"],
  ])("ignores %s before reading the body", async (_, extra, outcome) => {
    expect(await recordBeacon(beaconRequest(view, extra), ENV)).toBe(outcome);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ignores an invalid or oversized body", async () => {
    expect(await recordBeacon(beaconRequest("{}"), ENV)).toBe("invalid");
    expect(await recordBeacon(beaconRequest("x".repeat(2000)), ENV)).toBe("too-large");
    expect(rpc).not.toHaveBeenCalled();
  });
});
