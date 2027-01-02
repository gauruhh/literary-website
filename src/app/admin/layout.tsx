import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Logo } from "@/components/layout/Logo";
import { SkipLink } from "@/components/layout/SkipLink";
import { ThemeScript } from "@/components/layout/ThemeScript";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Icon } from "@/components/ui/Icon";
import { siteConfig } from "@/config/site";
import { fontVariables } from "@/styles/fonts";
import "@/styles/globals.css";
import "@/styles/studio.css";

/**
 * Root layout of the admin area: English-only (owner decision 2026-12-03), never indexed, never
 * cached (the proxy sends no-store and a strict nonce CSP). Literature edited here keeps its own
 * `lang` on each work container, so Nepali text still renders with the Devanagari face.
 */
export const metadata: Metadata = {
  title: {
    default: `Author studio · ${siteConfig.name}`,
    template: `%s · Author studio · ${siteConfig.name}`,
  },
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
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        <ThemeScript nonce={nonce} />
      </head>
      <body className="studio antialiased">
        <SkipLink label="Skip to content" />
        <header className="studio-header">
          <Link href="/admin" className="studio-brand">
            <Logo name="smiley" />
            Author studio
          </Link>
          <Link href="/" prefetch={false} className="studio-view-site">
            View website
            <Icon name="external" className="site-icon" />
          </Link>
          <ThemeToggle
            labels={{
              label: "Theme",
              toLight: "Switch to light theme",
              toDark: "Switch to dark theme",
            }}
          >
            <Icon name="moon" className="site-icon dark:hidden" />
            <Icon name="sun" className="site-icon hidden dark:block" />
          </ThemeToggle>
        </header>
        {/* A signed-in page is its navigation, then its content; the sign-in pages have no
            navigation and take the whole width (studio.css). */}
        <main id="content" tabIndex={-1} className="studio-body">
          {children}
        </main>
        <footer className="studio-footer">
          <p>Private author workspace. Times are Nepal time.</p>
        </footer>
      </body>
    </html>
  );
}
