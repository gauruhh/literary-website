import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, buildSecurityHeaders } from "./headers";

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
