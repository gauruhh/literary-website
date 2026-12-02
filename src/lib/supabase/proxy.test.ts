import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ClaimsResult = { data: { claims: Record<string, unknown> } | null; error: Error | null };
type FakeClient = { auth: { getClaims: () => Promise<ClaimsResult> } };

const getClaims = vi.fn(async (): Promise<ClaimsResult> => ({ data: null, error: null }));
const createServerClient = vi.fn<(url: string, key: string, options: unknown) => FakeClient>(
  () => ({ auth: { getClaims } }),
);
vi.mock("@supabase/ssr", () => ({
  createServerClient: (url: string, key: string, options: unknown) =>
    createServerClient(url, key, options),
}));

const { hasAuthCookie, refreshSession } = await import("./proxy");

function requestWith(cookie?: string) {
  return new NextRequest("http://localhost/ne", {
    headers: cookie ? { cookie } : {},
  });
}

describe("proxy session refresh (Phase 2 AC5)", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_unit-test-placeholder");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("recognises Supabase auth cookies, including chunked ones", () => {
    expect(hasAuthCookie(requestWith("sb-abcd-auth-token=x"))).toBe(true);
    expect(hasAuthCookie(requestWith("sb-abcd-auth-token.0=x; sb-abcd-auth-token.1=y"))).toBe(true);
    expect(hasAuthCookie(requestWith("theme=dark; NEXT_LOCALE=ne"))).toBe(false);
    expect(hasAuthCookie(requestWith("sb-abcd-auth-token-code-verifier=x"))).toBe(false);
    expect(hasAuthCookie(requestWith())).toBe(false);
  });

  it("does no auth work for anonymous visitors, so public pages stay cacheable", async () => {
    const response = NextResponse.next();
    const claims = await refreshSession(requestWith("theme=dark"), response);
    expect(claims).toBeNull();
    expect(createServerClient).not.toHaveBeenCalled();
    expect(response.headers.get("cache-control")).toBeNull();
  });

  it("validates and refreshes the session with getClaims when an auth cookie exists", async () => {
    await refreshSession(requestWith("sb-abcd-auth-token=x"), NextResponse.next());
    expect(createServerClient).toHaveBeenCalledOnce();
    expect(getClaims).toHaveBeenCalledOnce();
  });

  it("returns the verified claims for the admin gate, and null when verification fails", async () => {
    const claims = { sub: "11111111-1111-4111-8111-111111111111", aal: "aal2" };
    getClaims.mockResolvedValueOnce({ data: { claims }, error: null });
    await expect(
      refreshSession(requestWith("sb-abcd-auth-token=x"), NextResponse.next()),
    ).resolves.toEqual(claims);

    getClaims.mockResolvedValueOnce({ data: null, error: new Error("invalid JWT") });
    await expect(
      refreshSession(requestWith("sb-abcd-auth-token=forged"), NextResponse.next()),
    ).resolves.toBeNull();
  });

  it("writes refreshed cookies and Supabase's no-store headers onto the response", async () => {
    const response = NextResponse.next();
    createServerClient.mockImplementationOnce((...args) => {
      const options = args[2];
      const { cookies } = options as {
        cookies: {
          setAll: (
            c: { name: string; value: string; options: object }[],
            h: Record<string, string>,
          ) => void;
        };
      };
      return {
        auth: {
          getClaims: async () => {
            cookies.setAll([{ name: "sb-abcd-auth-token", value: "new", options: {} }], {
              "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
            });
            return { data: null, error: null };
          },
        },
      };
    });
    await refreshSession(requestWith("sb-abcd-auth-token=old"), response);
    expect(response.cookies.get("sb-abcd-auth-token")?.value).toBe("new");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("skips refresh when Supabase is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    await expect(
      refreshSession(requestWith("sb-abcd-auth-token=x"), NextResponse.next()),
    ).resolves.toBeNull();
    expect(createServerClient).not.toHaveBeenCalled();
  });
});
