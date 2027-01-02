import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { SOCIAL } from "./src/config/site";
import { assertEnvAtBuild } from "./src/lib/env";
import {
  buildCommonSecurityHeaders,
  buildContentSecurityPolicy,
  isHttpsOnly,
  originOf,
} from "./src/lib/security/headers";

const isDev = process.env.NODE_ENV !== "production";

// The browser talks to Supabase (auth, data) and loads public images from its Storage CDN.
const supabaseOrigin = originOf(process.env.NEXT_PUBLIC_SUPABASE_URL);

// HSTS and `upgrade-insecure-requests` only where the site is really served over HTTPS.
const httpsOnly = isHttpsOnly(process.env, isDev);

const withNextIntl = createNextIntlPlugin({
  requestConfig: "./src/i18n/request.ts",
  experimental: {
    // Generates a type declaration so message keys are type-checked against the English file.
    createMessagesDeclaration: "./messages/en.json",
  },
});

// Phase 7 design specimens (P7-1): files named `*.specimen.tsx` under src/app/specimen are routes
// only in builds made with DESIGN_SPECIMENS=1 (CI's design-review workflow, or a local preview).
// Every other build, production included, has no /specimen route at all; CI checks this
// (scripts/check-specimen-excluded.mjs).
const withSpecimens = process.env.DESIGN_SPECIMENS === "1";

const baseConfig: NextConfig = {
  reactStrictMode: true,
  pageExtensions: withSpecimens
    ? ["tsx", "ts", "jsx", "js", "specimen.tsx"]
    : ["tsx", "ts", "jsx", "js"],
  poweredByHeader: false,
  // Next 16.4 defaults (create-next-app): Cache Components + partial prefetching.
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // A request for help may bring three pictures of 5 MB (owner, 2026-12-28). Every Server Action
    // checks the size of what it uses itself; the proxy has to let the same amount through.
    serverActions: { bodySizeLimit: "16mb" },
    proxyClientMaxBodySize: "16mb",
  },
  // Allow `next dev` from 127.0.0.1 as well as localhost (Playwright uses 127.0.0.1).
  // ACCT-05 (P7-5 E3): a phone on the Wi-Fi address is blocked from the dev resources by default,
  // so the page never hydrates (the theme button does nothing; a refresh shows the device theme).
  // For phone testing, list the laptop's address in DEV_ALLOWED_ORIGINS (comma-separated, e.g.
  // 192.168.1.20) in .env.local and restart `next dev`. Development only; empty by default.
  allowedDevOrigins: [
    "127.0.0.1",
    ...(process.env.DEV_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ],
  // The PDF check runs in a worker thread loaded from disk at run time (src/lib/media/pdf/
  // inspect.ts), outside the bundle: ship the worker and pdf.js with the media page's function.
  // @napi-rs/canvas (pdf.js's optional drawing polyfill) is not needed to parse and is left out.
  // Both pages that take uploads (the keys are patterns, so `*` stands for the ids).
  outputFileTracingIncludes: {
    ...Object.fromEntries(
      ["/admin/media", "/admin/works/*/chapters/*"].map((page) => [
        page,
        [
          "./src/lib/media/pdf/worker.mjs",
          "./src/lib/media/pdf/inspect-core.mjs",
          "./node_modules/pdfjs-dist/package.json",
          "./node_modules/pdfjs-dist/legacy/build/pdf.mjs",
          "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
        ],
      ]),
    ),
    // The sharing cards are drawn from these files, read from disk at run time.
    "/share/**": ["./src/assets/fonts/*.ttf", "./src/assets/brand/share-*.png"],
  },
  async headers() {
    const origins = supabaseOrigin ? [supabaseOrigin] : [];
    const options = { isDev, httpsOnly, connectSrc: origins, imgSrc: origins };
    return [
      // The admin-only manga sandbox may be framed by our own pages (its CSP says
      // frame-ancestors 'self'); everything else keeps X-Frame-Options: DENY.
      {
        source: "/((?!admin/media/[^/]+/sandbox).*)",
        headers: buildCommonSecurityHeaders(options),
      },
      {
        source: "/admin/media/:id/sandbox",
        headers: buildCommonSecurityHeaders(options).filter(
          (header) => header.key !== "X-Frame-Options",
        ),
      },
      // The static CSP covers everything except the admin area and the reader account pages,
      // with contact, help and the prompts before the author's pages elsewhere, whose strict per-request nonce policy is set by the proxy (src/proxy.ts), and media files, whose route sets a stricter
      // `default-src 'none'` policy itself. Two policies would both be enforced, and this one
      // would replace the route's.
      {
        source: `/((?!admin(?:/|$)|media/|(?:ne|en)/(?:(?:account|help)(?:/|$)|(?:contact|go/(?:${SOCIAL.join("|")}))/?$)).*)`,
        headers: [{ key: "Content-Security-Policy", value: buildContentSecurityPolicy(options) }],
      },
      // The way to the author's pages elsewhere: they do not learn where the reader came from.
      {
        source: "/go/:network",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      // Public pictures made to be shown elsewhere: the smiley in the account emails and the
      // sharing cards. Everything else stays readable by this site only.
      {
        source: "/:folder(brand|share)/:path*",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
    ];
  },
};

export default function nextConfig(phase: string): NextConfig {
  // `next build` / `next start` fail fast on missing or invalid configuration. Other phases
  // (`next dev`, `next typegen`) only warn, so the public preview and CI type checks run
  // before Supabase is configured.
  const isTypegen = process.argv.includes("typegen"); // `next typegen` reports the build phase
  const strict =
    !isTypegen && (phase === PHASE_PRODUCTION_BUILD || phase === PHASE_PRODUCTION_SERVER);
  assertEnvAtBuild(process.env, strict ? "production" : "development");
  return withNextIntl(baseConfig);
}
