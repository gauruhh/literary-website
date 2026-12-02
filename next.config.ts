import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { assertEnvAtBuild } from "./src/lib/env";
import { buildSecurityHeaders } from "./src/lib/security/headers";

const isDev = process.env.NODE_ENV !== "production";

// The browser talks to Supabase (auth, data) and loads public images from its Storage CDN.
const supabaseOrigin = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
      : null;
  } catch {
    return null;
  }
})();

// HSTS and `upgrade-insecure-requests` only where the site is really served over HTTPS:
// Vercel deployments (always HTTPS) or an explicit https:// NEXT_PUBLIC_SITE_URL.
// Production builds served over plain HTTP (local `next start`, CI E2E) must not send them.
const httpsOnly =
  !isDev &&
  (process.env.VERCEL === "1" || (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://"));

const withNextIntl = createNextIntlPlugin({
  requestConfig: "./src/i18n/request.ts",
  experimental: {
    // Generates a type declaration so message keys are type-checked against the English file.
    createMessagesDeclaration: "./messages/en.json",
  },
});

const baseConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Next 16.4 defaults (create-next-app): Cache Components + partial prefetching.
  cacheComponents: true,
  partialPrefetching: true,
  // Allow `next dev` from 127.0.0.1 as well as localhost (Playwright uses 127.0.0.1).
  allowedDevOrigins: ["127.0.0.1"],
  async headers() {
    const origins = supabaseOrigin ? [supabaseOrigin] : [];
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({ isDev, httpsOnly, connectSrc: origins, imgSrc: origins }),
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
