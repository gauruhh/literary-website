/**
 * Security headers applied to every response (ARCHITECTURE.md ADR-013, REQUIREMENTS.md SR-11).
 *
 * Public reading pages are statically rendered and cached, so they cannot carry a per-request
 * nonce. They therefore use a static policy that still allows Next.js's inline bootstrap scripts
 * ('unsafe-inline'). This is acceptable because public pages never render untrusted HTML:
 * content is rendered from a validated document schema and comments are plain text.
 * A strict nonce-based policy for /admin and auth pages arrives with those pages (Phase 2/3).
 *
 * Kept framework-free so it can be unit-tested and imported by next.config.ts.
 */

export type SecurityHeader = { key: string; value: string };

export type SecurityHeaderOptions = {
  /** Development needs 'unsafe-eval' (React debugging) and must not upgrade http://localhost. */
  isDev: boolean;
  /** Extra origins allowed for fetch/XHR/WebSocket (e.g. the Supabase project URL in Phase 2). */
  connectSrc?: readonly string[];
  /** Extra origins allowed for images (e.g. the public storage bucket in Phase 3). */
  imgSrc?: readonly string[];
};

export function buildContentSecurityPolicy({
  isDev,
  connectSrc = [],
  imgSrc = [],
}: SecurityHeaderOptions): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...imgSrc],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...connectSrc],
    "media-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "frame-src": ["'none'"],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
  };

  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (!isDev) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

export function buildSecurityHeaders(options: SecurityHeaderOptions): SecurityHeader[] {
  const headers: SecurityHeader[] = [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value:
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=(), interest-cohort=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "on" },
  ];

  // HSTS only over real HTTPS deployments; `preload` waits until the domain is final.
  if (!options.isDev) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    });
  }

  return headers;
}
