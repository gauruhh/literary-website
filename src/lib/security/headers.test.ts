import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, buildSecurityHeaders } from "./headers";

const byKey = (isDev: boolean) =>
  Object.fromEntries(buildSecurityHeaders({ isDev }).map(({ key, value }) => [key, value]));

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

  it("locks down framing, plugins and base URI", () => {
    const csp = buildContentSecurityPolicy({ isDev: false });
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
