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
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2 sm:px-8">
        <Link
          href="/"
          className="group flex items-baseline gap-2 py-2 font-display text-xl text-ink no-underline sm:text-2xl"
        >
          <span>{name}</span>
          {siteConfig.nameIsPlaceholder && (
            <span className="sr-only">({t("placeholderName")})</span>
          )}
        </Link>
        <div className="flex items-center gap-1 sm:gap-3">
          <SiteNav />
          <span aria-hidden="true" className="hidden h-5 w-px bg-parchment md:block" />
          <LocaleSwitch />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
