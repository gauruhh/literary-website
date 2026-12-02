import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeClient = { auth: { getClaims: () => Promise<{ data: null; error: null }> } };

const getClaims = vi.fn(async () => ({ data: null, error: null }));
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
    const result = await refreshSession(requestWith("theme=dark"), response);
    expect(result).toBe(response);
    expect(createServerClient).not.toHaveBeenCalled();
    expect(result.headers.get("cache-control")).toBeNull();
  });

  it("validates and refreshes the session with getClaims when an auth cookie exists", async () => {
    await refreshSession(requestWith("sb-abcd-auth-token=x"), NextResponse.next());
    expect(createServerClient).toHaveBeenCalledOnce();
    expect(getClaims).toHaveBeenCalledOnce();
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
    await refreshSession(requestWith("sb-abcd-auth-token=x"), NextResponse.next());
    expect(createServerClient).not.toHaveBeenCalled();
  });
});
