"use client";

import { useLocale } from "next-intl";
import { Fragment } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/** The compact marks of the approved header; each link's name adds the full language name. */
const SHORT: Record<(typeof routing.locales)[number], string> = { ne: "ने", en: "EN" };

/**
 * Plain links (work without JavaScript) to the same page in the other interface language,
 * shown compactly as ने / EN (Phase 7 P7-3). Strings come as props from the server (Phase 4 R6,
 * OI-02: no message formatter in the client).
 */
export function LocaleSwitch({ labels }: { labels: { label: string; ne: string; en: string } }) {
  const current = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={labels.label} className="site-lang">
      {routing.locales.map((locale, index) => (
        <Fragment key={locale}>
          {index > 0 && (
            <span aria-hidden="true" className="site-lang-sep">
              /
            </span>
          )}
          <Link
            href={pathname}
            locale={locale}
            lang={locale}
            hrefLang={locale}
            // Label in name (WCAG 2.5.3): the visible mark first, so "EN" can be spoken to it.
            aria-label={`${SHORT[locale]} (${labels[locale]})`}
            aria-current={locale === current ? "true" : undefined}
          >
            {SHORT[locale]}
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
