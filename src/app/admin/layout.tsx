import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminThemeSync } from "@/components/admin/AdminThemeSync";
import { siteConfig } from "@/config/site";
import { fontVariables } from "@/styles/fonts";
import "@/styles/globals.css";

/**
 * Root layout of the admin area: English-only (owner decision 2026-12-03), never indexed, never
 * cached (the proxy sends no-store and a strict nonce CSP). Literature edited here keeps its own
 * `lang` on each work container, so Nepali text still renders with the Devanagari face.
 */
export const metadata: Metadata = {
  title: { default: "Admin", template: `%s · Admin · ${siteConfig.name.en}` },
  robots: { index: false, follow: false },
};

/**
 * No static shell: the admin area renders entirely at request time, so Next.js can put this
 * response's CSP nonce on every script (a prerendered shell cannot carry one; Next's CSP guide).
 * `instant = false` tells Cache Components this blocking route is intended.
 */
export const instant = false;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await connection();
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col antialiased">
        <AdminThemeSync />
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-ink focus:px-4 focus:py-2 focus:text-paper"
        >
          Skip to content
        </a>
        <header className="border-b border-parchment">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
            <p className="font-display text-lg">
              {siteConfig.name.en} <span className="text-ink-muted">· Admin</span>
            </p>
          </div>
        </header>
        <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
          <div className="mx-auto max-w-4xl px-4 py-10">
            {/* Pages read the session; the boundary streams them after the header. */}
            <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>{children}</Suspense>
          </div>
        </main>
      </body>
    </html>
  );
}
