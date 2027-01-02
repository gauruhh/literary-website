import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for the email link (Phase 5 C1; AUTH-01 in P7-6 B): where it leads, and that no
 * address in it can lead anywhere but this site's own pages. The real links are followed in
 * e2e-auth/reader-account.spec.ts and protected-works.spec.ts. Placeholder values only.
 */
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
const SITE = "http://127.0.0.1:3200";
vi.mock("@/config/site", async (original) => ({
  ...(await original<object>()),
  siteConfig: { url: "http://127.0.0.1:3200" },
}));

let refused = false;
const verifyOtp = vi.fn(async () =>
  refused
    ? { data: { user: null }, error: { status: 403, code: "otp_expired" } }
    : { data: { user: { id: "reader", user_metadata: { locale: "en" } } }, error: null },
);
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { verifyOtp },
    from: () => ({ update: () => ({ eq: async () => ({}) }) }),
  }),
}));

const { GET } = await import("./route");

const follow = async (next: string | null, type = "signup") => {
  const url = new URL("/auth/confirm", SITE);
  url.searchParams.set("token_hash", "placeholder-token");
  url.searchParams.set("type", type);
  if (next !== null) url.searchParams.set("next", next);
  const response = await GET(new NextRequest(url));
  expect(response.status).toBe(303);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  return response.headers.get("location");
};
const carrying = (inner: string, locale = "en") =>
  `${SITE}/${locale}/account?welcome=1&next=${encodeURIComponent(inner)}`;

beforeEach(() => {
  refused = false;
});

describe("/auth/confirm", () => {
  it("opens the reading page the new reader came from", async () => {
    expect(await follow(carrying("/en/works/placeholder"))).toBe("/en/works/placeholder");
    expect(await follow(carrying("/ne/account/read/placeholder/c-2", "ne"))).toBe(
      "/ne/account/read/placeholder/c-2?welcome=1",
    );
  });

  it("leads to the account when there is none", async () => {
    expect(await follow(`${SITE}/en/account?welcome=1`)).toBe("/en/account?welcome=1");
    expect(await follow(null)).toBe("/ne/account?welcome=1");
  });

  it("never leaves this site, whatever the address says", async () => {
    for (const next of [
      "https://evil.example/en/account?welcome=1&next=%2Fen%2Fworks%2Fx",
      "//evil.example/en/works/x",
      "/en/\\evil.example",
      "/en/../admin",
      "javascript:alert(1)",
      `${SITE}.evil.example/en/works/x`,
      `${SITE}@evil.example/en/works/x`,
    ]) {
      expect(await follow(next), next).toBe("/ne/account?welcome=1");
    }
    for (const inner of ["//evil.example", "https://evil.example/en/works/x", "/\\evil.example"]) {
      // The bad inner address is never followed: the reader stays on the account page.
      const target = (await follow(carrying(inner)))!;
      expect(new URL(target, SITE).origin, inner).toBe(SITE);
      expect(new URL(target, SITE).pathname, inner).toMatch(/^\/(ne|en)\/account$/);
    }
  });

  it("an expired or used link keeps the reading page through the sign-in page", async () => {
    refused = true;
    expect(await follow(carrying("/en/account/read/placeholder/c-2"))).toBe(
      "/en/account/sign-in?link=invalid&next=%2Fen%2Faccount%2Fread%2Fplaceholder%2Fc-2",
    );
    expect(await follow(carrying("//evil.example"))).toBe("/en/account/sign-in?link=invalid");
    expect(await follow(`${SITE}/en/account?welcome=1`)).toBe("/en/account/sign-in?link=invalid");
  });

  it("a recovery link always leads to the new-password form", async () => {
    const reset = (inner: string) =>
      `${SITE}/en/account/new-password?next=${encodeURIComponent(inner)}`;
    // The reading page is kept for after the change (P7-7 A); anything else is dropped.
    expect(await follow(reset("/en/works/placeholder"), "recovery")).toBe(
      "/en/account/new-password?next=%2Fen%2Fworks%2Fplaceholder",
    );
    for (const inner of ["//evil.example", "https://evil.example/en/works/x", "/admin"]) {
      expect(await follow(reset(inner), "recovery"), inner).toBe("/en/account/new-password");
    }
  });
});
