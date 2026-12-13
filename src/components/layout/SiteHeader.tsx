import { useLocale, useTranslations } from "next-intl";
import { siteConfig } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { LocaleSwitch } from "./LocaleSwitch";
import { NAV_ITEMS } from "./nav-items";
import { SiteNav, type SiteNavLabels } from "./SiteNav";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const locale = useLocale();
  const t = useTranslations("Meta");
  const nav = useTranslations("Nav");
  const account = useTranslations("Account");
  const localeNames = useTranslations("Locale");
  const theme = useTranslations("Theme");
  const search = useTranslations("Search");
  const navLabels = Object.fromEntries([
    ...NAV_ITEMS.map((item) => [item.key, nav(item.key)]),
    ["primary", nav("primary")],
    ["menu", nav("menu")],
    ["account", account("nav")],
    ["search", search("nav")],
  ]) as SiteNavLabels;
  const name = siteConfig.name[locale];

  return (
    <header className="relative border-b border-parchment">
      <div className="layout-full flex items-center justify-between gap-2 py-2 sm:gap-4">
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
          <SiteNav labels={navLabels} />
          <span aria-hidden="true" className="hidden h-5 w-px bg-parchment md:block" />
          <LocaleSwitch
            labels={{ label: localeNames("label"), ne: localeNames("ne"), en: localeNames("en") }}
          />
          <ThemeToggle
            labels={{ label: theme("label"), toLight: theme("toLight"), toDark: theme("toDark") }}
          />
          {/* FR-22: a plain link to the search page (no search box or script in the header in
              V1). Below md it is in the Contents menu. */}
          <Link
            href="/search"
            className="hidden min-h-6 items-center px-1 text-sm text-ink underline-offset-4 hover:underline md:inline-flex"
            data-testid="search-link"
          >
            {search("nav")}
          </Link>
          {/* Same link for everyone (no per-reader state in the cached header): the account
              page shows the sign-in form or the reader's account. Below md it is in the
              Contents menu. */}
          <Link
            href="/account"
            className="hidden min-h-6 items-center px-1 text-sm text-ink underline-offset-4 hover:underline md:inline-flex"
            data-testid="account-link"
          >
            {account("nav")}
          </Link>
        </div>
      </div>
    </header>
  );
}
