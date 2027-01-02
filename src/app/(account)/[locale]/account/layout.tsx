import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PreviewNotice } from "@/components/layout/PreviewNotice";
import { ReturningHeader } from "@/components/layout/ReturningHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SkipLink } from "@/components/layout/SkipLink";
import { ThemeHandoff } from "@/components/layout/ThemeHandoff";
import { ThemeScript } from "@/components/layout/ThemeScript";
import { siteConfig } from "@/config/site";
import { CookieChoice } from "@/features/consent/CookieChoice";
import { PolicyNews } from "@/features/legal/PolicyNews";
import { routing } from "@/i18n/routing";
import { fontVariables } from "@/styles/fonts";
import "@/styles/globals.css";

/**
 * Root layout of the reader account pages (Phase 5 C1): sign-up, sign-in, password reset and
 * the account itself. A separate root layout from the reading pages so that it can render
 * entirely at request time: the proxy gives these pages a strict per-request nonce CSP
 * (ADR-013), which a prerendered shell cannot carry, and they are never cached or indexed.
 * The reading pages keep their static shell. Same header, footer and design tokens.
 */
export const instant = false;

/** Declares the root `locale` values; rendering still happens per request (`connection()`). */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return {
    metadataBase: new URL(siteConfig.url),
    title: {
      default: `${t("title")} | ${siteConfig.name}`,
      template: `%s | ${siteConfig.name}`,
    },
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f4ec" },
    { media: "(prefers-color-scheme: dark)", color: "#161616" },
  ],
};

export default async function AccountLayout({
  children,
  params,
}: LayoutProps<"/[locale]/account">) {
  await connection();
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang={locale} className={fontVariables} suppressHydrationWarning>
      <head>
        <ThemeScript nonce={nonce} />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        {/* The provider gives links their locale; forms take their strings as props, and only the
            error page, which cannot, reads its texts from it. */}
        <NextIntlClientProvider messages={{ Error: (await getMessages()).Error }}>
          <ThemeHandoff />
          <SkipLink label={(await getTranslations("Nav"))("skip")} />
          <PreviewNotice />
          <PolicyNews />
          <SiteHeader />
          <ReturningHeader />
          <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
            {/* No Suspense here: the page arrives whole in the HTML, so sign-in, the key form and
                the account show without waiting for a script (OI-S8). */}
            {children}
          </main>
          <SiteFooter />
          <CookieChoice />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
