import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { PreviewNotice } from "@/components/layout/PreviewNotice";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SkipLink } from "@/components/layout/SkipLink";
import { ThemeScript } from "@/components/layout/ThemeScript";
import { siteConfig } from "@/config/site";
import { ogLocale } from "@/lib/seo/metadata";
import { routing } from "@/i18n/routing";
import { fontVariables } from "@/styles/fonts";
import "@/styles/globals.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations("Meta");
  const name = siteConfig.name[locale];

  return {
    metadataBase: new URL(siteConfig.url),
    title: { default: name, template: `%s · ${name}` },
    description: t("description"),
    // Canonical and language alternates are set by each page (pageAlternates, Phase 4 R5).
    openGraph: { siteName: name, locale: ogLocale(locale === "en" ? "en" : "ne") },
    // Foundation preview: keep out of search engines until launch (ROADMAP Phase 7).
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f0e6" },
    { media: "(prefers-color-scheme: dark)", color: "#141414" },
  ],
};

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await getLocale();

  return (
    // data-theme is set before paint by ThemeScript, so React must not warn about it.
    <html lang={locale} className={fontVariables} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        {/* Client components take their strings as props (OI-02); only the error boundary,
            which cannot, reads its texts from the provider. */}
        <NextIntlClientProvider messages={{ Error: (await getMessages()).Error }}>
          <SkipLink label={(await getTranslations("Nav"))("skip")} />
          <PreviewNotice />
          <SiteHeader />
          <main id="content" tabIndex={-1} className="flex-1 focus:outline-none">
            {children}
          </main>
          <SiteFooter />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
