"use client";

import { useLocale } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/**
 * Plain links (work without JavaScript) to the same page in the other interface language.
 * Strings come as props from the server (Phase 4 R6, OI-02: no message formatter in the client).
 */
export function LocaleSwitch({ labels }: { labels: { label: string; ne: string; en: string } }) {
  const current = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={labels.label} className="flex items-center text-sm">
      {routing.locales.map((locale, index) => {
        const isCurrent = locale === current;
        return (
          <span key={locale} className="flex items-center">
            {index > 0 && (
              <span aria-hidden="true" className="px-1 text-parchment">
                /
              </span>
            )}
            <Link
              href={pathname}
              locale={locale}
              lang={locale}
              hrefLang={locale}
              aria-current={isCurrent ? "true" : undefined}
              className={
                isCurrent
                  ? "px-1.5 py-2 text-ink underline decoration-sepia underline-offset-4"
                  : "px-1.5 py-2 text-ink-muted no-underline hover:text-ink"
              }
            >
              {labels[locale]}
            </Link>
          </span>
        );
      })}
    </nav>
  );
}
