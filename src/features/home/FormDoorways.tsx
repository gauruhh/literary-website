import { useFormatter, useLocale, useTranslations } from "next-intl";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { Link } from "@/i18n/navigation";
import type { LiteraryForm } from "@/lib/content/types";

/** The four forms as a short contents page: number, name in both scripts, count. */
export function FormDoorways({ counts }: { counts: Readonly<Record<LiteraryForm, number>> }) {
  const t = useTranslations("Forms");
  const home = useTranslations("Home");
  const format = useFormatter();
  const locale = useLocale();
  const otherLocale = locale === "ne" ? "en" : "ne";

  return (
    <ol className="border-t border-parchment">
      {NAV_ITEMS.map((item, index) => (
        <li key={item.key} className="border-b border-parchment">
          <Link
            href={item.href}
            className="group grid grid-cols-[2rem_1fr_auto] items-baseline gap-x-3 py-5 no-underline transition-colors hover:bg-surface sm:px-2"
          >
            <span aria-hidden="true" className="text-sm text-ink-muted tabular-nums">
              {format.number(index + 1)}
            </span>
            <span>
              <span className="block font-display text-[1.9rem] leading-tight text-ink group-hover:underline group-hover:decoration-sepia">
                {t(`${item.key}.title`)}
              </span>
              <span
                lang={otherLocale}
                className="block font-display text-lg text-sepia-text italic"
              >
                {t(`${item.key}.otherName`)}
              </span>
              <span className="mt-1 block text-[0.95rem] text-ink-muted">
                {t(`${item.key}.description`)}
              </span>
            </span>
            <span className="text-sm whitespace-nowrap text-ink-muted">
              {home("worksInForm", { count: counts[item.key] })}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
