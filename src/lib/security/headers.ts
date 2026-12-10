/**
 * Security headers applied to every response (ARCHITECTURE.md ADR-013, REQUIREMENTS.md SR-11).
 *
 * Public reading pages are statically rendered and cached, so they cannot carry a per-request
 * nonce. They therefore use a static policy that still allows Next.js's inline bootstrap scripts
 * ('unsafe-inline'). This is acceptable because public pages never render untrusted HTML:
 * content is rendered from a validated document schema and comments are plain text.
 * The admin area (`/admin`, always dynamic) gets a strict nonce-based policy instead, built per
 * request in the proxy by buildAdminContentSecurityPolicy (ADR-013, OI-06).
 *
 * Kept framework-free so it can be unit-tested and imported by next.config.ts and the proxy.
 */

export type SecurityHeader = { key: string; value: string };

export type SecurityHeaderOptions = {
  /** Development needs 'unsafe-eval' (React debugging). */
  isDev: boolean;
  /**
   * True only when the site is served exclusively over HTTPS (a real deployment). Enables HSTS
   * and `upgrade-insecure-requests`. It must stay false for production builds served over plain
   * HTTP (local `next start`, CI E2E): there, browsers that honour these directives on loopback
   * (WebKit) rewrite every script and stylesheet request to an https:// URL that doesn't exist,
   * and the page loads without CSS or JavaScript.
   */
  httpsOnly?: boolean;
  /** Extra origins allowed for fetch/XHR/WebSocket (e.g. the Supabase project URL). */
  connectSrc?: readonly string[];
  /** Extra origins allowed for images (e.g. the public storage bucket). */
  imgSrc?: readonly string[];
};

function serialise(directives: Record<string, string[]>, httpsOnly: boolean): string {
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (httpsOnly) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

/** Static policy for the public, cacheable pages. */
export function buildContentSecurityPolicy({
  isDev,
  httpsOnly = false,
  connectSrc = [],
  imgSrc = [],
}: SecurityHeaderOptions): string {
  return serialise(
    {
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
    },
    httpsOnly,
  );
}

/** A fresh, unguessable nonce for one response (128 bits, base64). */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

const NONCE_PATTERN = /^[A-Za-z0-9+/_-]{16,}={0,2}$/;

/**
 * Strict policy for the admin area. Only scripts carrying this response's nonce run
 * ('strict-dynamic' lets them load their own chunks); no inline script or style without the
 * nonce, and no eval outside development. Next.js reads the nonce from this header and applies
 * it to its own scripts and styles.
 */
export function buildAdminContentSecurityPolicy({
  nonce,
  isDev,
  httpsOnly = false,
  connectSrc = [],
  imgSrc = [],
  selfFrames = true,
}: SecurityHeaderOptions & {
  nonce: string;
  /** Reader account pages frame nothing (`frame-src 'none'`). */
  selfFrames?: boolean;
}): string {
  if (!NONCE_PATTERN.test(nonce)) throw new Error("Invalid CSP nonce");
  return serialise(
    {
      "default-src": ["'self'"],
      "script-src": [
        "'self'",
        `'nonce-${nonce}'`,
        "'strict-dynamic'",
        ...(isDev ? ["'unsafe-eval'"] : []),
      ],
      // Development tooling injects styles without a nonce; production allows only the nonce.
      "style-src": ["'self'", ...(isDev ? ["'unsafe-inline'"] : [`'nonce-${nonce}'`])],
      "img-src": ["'self'", "data:", "blob:", ...imgSrc],
      "font-src": ["'self'"],
      "connect-src": ["'self'", ...connectSrc],
      "media-src": ["'self'"],
      "object-src": ["'none'"],
      "base-uri": ["'none'"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'none'"],
      // Only for the admin-only sandboxed view of a manga original (M5 checkpoint 3).
      "frame-src": [selfFrames ? "'self'" : "'none'"],
      "worker-src": ["'self'", "blob:"],
      "manifest-src": ["'self'"],
    },
    httpsOnly,
  );
}

/** Every header except the Content-Security-Policy (which differs for the admin area). */
export function buildCommonSecurityHeaders(options: SecurityHeaderOptions): SecurityHeader[] {
  const headers: SecurityHeader[] = [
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
  if (options.httpsOnly) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    });
  }

  return headers;
}

export function buildSecurityHeaders(options: SecurityHeaderOptions): SecurityHeader[] {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(options) },
    ...buildCommonSecurityHeaders(options),
  ];
}

/**
 * Where the site is really served over HTTPS (HSTS, `upgrade-insecure-requests`): Vercel
 * deployments or an explicit https:// NEXT_PUBLIC_SITE_URL. Never in development, and never
 * for production builds served over plain HTTP (local `next start`, CI E2E).
 */
export function isHttpsOnly(
  env: Readonly<Record<string, string | undefined>>,
  isDev: boolean,
): boolean {
  return !isDev && (env.VERCEL === "1" || (env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://"));
}

/** The origin of a URL (e.g. the Supabase project), or null if absent or invalid. */
export function originOf(url: string | undefined): string | null {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}
