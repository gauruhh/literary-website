import { useLocale, useTranslations } from "next-intl";
import { siteConfig } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { LocaleSwitch } from "./LocaleSwitch";
import { SiteNav } from "./SiteNav";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const locale = useLocale();
  const t = useTranslations("Meta");
  const name = siteConfig.name[locale];

  return (
    <header className="relative border-b border-parchment">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2 sm:gap-4 sm:px-8">
        <Link
          href="/"
          className="group flex min-w-0 items-baseline gap-2 py-2 font-display text-xl text-ink no-underline sm:text-2xl"
        >
          {/* May truncate on very narrow screens rather than push the controls off-screen. */}
          <span className="truncate">{name}</span>
          {siteConfig.nameIsPlaceholder && (
            <span className="sr-only">({t("placeholderName")})</span>
          )}
        </Link>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <SiteNav />
          <span aria-hidden="true" className="hidden h-5 w-px bg-parchment md:block" />
          <LocaleSwitch />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
