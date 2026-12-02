"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/** Plain links (work without JavaScript) to the same page in the other interface language. */
export function LocaleSwitch() {
  const t = useTranslations("Locale");
  const current = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={t("label")} className="flex items-center text-sm">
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
              {t(locale)}
            </Link>
          </span>
        );
      })}
    </nav>
  );
}
