import { describe, expect, it } from "vitest";
import {
  buildAdminContentSecurityPolicy,
  buildCommonSecurityHeaders,
  buildContentSecurityPolicy,
  buildSecurityHeaders,
  createNonce,
  isHttpsOnly,
  originOf,
} from "./headers";

const byKey = (isDev: boolean, httpsOnly = !isDev) =>
  Object.fromEntries(
    buildSecurityHeaders({ isDev, httpsOnly }).map(({ key, value }) => [key, value]),
  );

describe("security headers (SR-11, ST-14)", () => {
  it("includes the baseline headers in production", () => {
    const headers = byKey(false);
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
    expect(headers["Strict-Transport-Security"]).toMatch(/max-age=\d{8}/);
    expect(headers["Content-Security-Policy"]).toBeDefined();
  });

  it("omits HSTS in development (http://localhost)", () => {
    expect(byKey(true)["Strict-Transport-Security"]).toBeUndefined();
  });

  it("omits HSTS and HTTPS upgrades for production builds served over plain HTTP", () => {
    // Regression: WebKit honoured both on http://127.0.0.1 in CI and loaded no CSS/JS.
    const headers = byKey(false, false);
    expect(headers["Strict-Transport-Security"]).toBeUndefined();
    expect(headers["Content-Security-Policy"]).not.toContain("upgrade-insecure-requests");
    // Everything else stays as strict as on HTTPS.
    expect(headers["Content-Security-Policy"]).not.toContain("'unsafe-eval'");
    expect(headers["X-Frame-Options"]).toBe("DENY");
  });

  it("defaults to no HTTPS-only directives unless explicitly enabled", () => {
    expect(buildContentSecurityPolicy({ isDev: false })).not.toContain("upgrade-insecure-requests");
  });

  it("locks down framing, plugins and base URI, and upgrades requests on HTTPS deployments", () => {
    const csp = buildContentSecurityPolicy({ isDev: false, httpsOnly: true });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("allows 'unsafe-eval' only in development", () => {
    expect(buildContentSecurityPolicy({ isDev: true })).toContain("'unsafe-eval'");
    expect(buildContentSecurityPolicy({ isDev: false })).not.toContain("'unsafe-eval'");
  });

  it("adds extra connect and image origins when configured", () => {
    const csp = buildContentSecurityPolicy({
      isDev: false,
      connectSrc: ["https://example.supabase.co"],
      imgSrc: ["https://cdn.example.org"],
    });
    expect(csp).toMatch(/connect-src 'self' https:\/\/example\.supabase\.co/);
    expect(csp).toMatch(/img-src [^;]*https:\/\/cdn\.example\.org/);
  });
});

describe("admin content security policy (OI-06, ST-14)", () => {
  const nonce = createNonce();
  const directive = (csp: string, name: string) =>
    csp.split("; ").find((part) => part.startsWith(`${name} `)) ?? "";

  it("creates a different 128-bit nonce for every response", () => {
    const nonces = new Set(Array.from({ length: 50 }, () => createNonce()));
    expect(nonces.size).toBe(50);
    expect(atob(nonce)).toHaveLength(16);
  });

  it("allows only nonce-carrying scripts in production: no inline, no eval", () => {
    const csp = buildAdminContentSecurityPolicy({ nonce, isDev: false });
    const scripts = directive(csp, "script-src");
    expect(scripts).toContain(`'nonce-${nonce}'`);
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
    expect(directive(csp, "style-src")).toBe(`style-src 'self' 'nonce-${nonce}'`);
  });

  it("keeps framing, plugins, base URI and form targets locked down", () => {
    const csp = buildAdminContentSecurityPolicy({ nonce, isDev: false, httpsOnly: true });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(buildAdminContentSecurityPolicy({ nonce, isDev: false })).not.toContain(
      "upgrade-insecure-requests",
    );
  });

  it("allows eval only in development", () => {
    const csp = buildAdminContentSecurityPolicy({ nonce, isDev: true });
    expect(directive(csp, "script-src")).toContain("'unsafe-eval'");
  });

  it("rejects a malformed nonce instead of emitting a broken policy", () => {
    expect(() =>
      buildAdminContentSecurityPolicy({ nonce: "x' 'unsafe-inline", isDev: false }),
    ).toThrow();
    expect(() => buildAdminContentSecurityPolicy({ nonce: "", isDev: false })).toThrow();
  });

  it("adds the Supabase origin for connections and images", () => {
    const csp = buildAdminContentSecurityPolicy({
      nonce,
      isDev: false,
      connectSrc: ["https://example.supabase.co"],
      imgSrc: ["https://example.supabase.co"],
    });
    expect(directive(csp, "connect-src")).toBe("connect-src 'self' https://example.supabase.co");
    expect(directive(csp, "img-src")).toContain("https://example.supabase.co");
  });
});

describe("shared header helpers", () => {
  it("common headers carry everything except the CSP", () => {
    const keys = buildCommonSecurityHeaders({ isDev: false, httpsOnly: true }).map((h) => h.key);
    expect(keys).not.toContain("Content-Security-Policy");
    expect(keys).toEqual(expect.arrayContaining(["X-Frame-Options", "Strict-Transport-Security"]));
  });

  it("detects HTTPS-only deployments", () => {
    expect(isHttpsOnly({ VERCEL: "1" }, false)).toBe(true);
    expect(isHttpsOnly({ NEXT_PUBLIC_SITE_URL: "https://example.org" }, false)).toBe(true);
    expect(isHttpsOnly({ NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3100" }, false)).toBe(false);
    expect(isHttpsOnly({ VERCEL: "1" }, true)).toBe(false);
  });

  it("extracts origins safely", () => {
    expect(originOf("https://abc.supabase.co/rest/v1")).toBe("https://abc.supabase.co");
    expect(originOf("not a url")).toBeNull();
    expect(originOf(undefined)).toBeNull();
  });
});
