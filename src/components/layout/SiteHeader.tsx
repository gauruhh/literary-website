import { useLocale, useTranslations } from "next-intl";
import { FORM_ICON, Icon } from "@/components/ui/Icon";
import { siteConfig } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { LocaleSwitch } from "./LocaleSwitch";
import { Logo } from "./Logo";
import { NAV_ITEMS } from "./nav-items";
import { AccountLink, DesktopNav, MobileMenu, SearchLink, type SiteNavLabels } from "./SiteNav";
import { ThemeToggle } from "./ThemeToggle";

/**
 * The compact, full-width header of the approved specimens (Phase 7 P7-3). Wide screens: the
 * owner's smiley, the four forms, then Search, the language switch, the theme and the account. Below
 * 64rem: the smiley, then Search, the Contents menu, language, theme and account as icons. The
 * same for every visitor (cached); a signed-in reader's picture is filled in by the account
 * link in the browser.
 */
export function SiteHeader() {
  const locale = useLocale();
  const nav = useTranslations("Nav");
  const account = useTranslations("Account");
  const localeNames = useTranslations("Locale");
  const theme = useTranslations("Theme");
  const search = useTranslations("Search");
  const collections = useTranslations("CollectionsIndex");
  const labels = Object.fromEntries([
    ...NAV_ITEMS.map((item) => [item.key, nav(item.key)]),
    ["primary", nav("primary")],
    ["menu", nav("menu")],
    ["account", account("nav")],
    ["search", search("nav")],
    ["unread", account("navUnread")],
  ]) as SiteNavLabels;
  const markLabel = `${siteConfig.name}, ${nav("home")}`;
  // The phone menu's rows: the four forms, then Collections & Series (NAV-02).
  const menuItems = [
    ...NAV_ITEMS.map((item) => ({
      href: item.href,
      label: labels[item.key],
      icon: <Icon name={FORM_ICON[item.key]} className="site-icon" />,
    })),
    {
      href: "/collections",
      label: collections("title"),
      icon: <Icon name="shelf" className="site-icon" />,
    },
  ];

  return (
    <header id="top" tabIndex={-1} className="site-header">
      <div className="layout-full site-header-row">
        <Link href="/" className="site-logo" data-testid="site-logo">
          <Logo name="smiley" />
          <span className="sr-only">{markLabel}</span>
        </Link>
        <DesktopNav labels={labels} />
        <div className="site-tools">
          <SearchLink label={labels.search} icon={<Icon name="search" className="site-icon" />} />
          <MobileMenu
            labels={labels}
            toggleIcons={
              <>
                {/* One at a time, from the native open state (no script needed). */}
                <Icon name="menu" className="site-icon group-open:hidden" />
                <Icon name="close" className="site-icon hidden group-open:inline-block" />
              </>
            }
            items={menuItems}
            mark={
              <Link href="/" className="site-logo">
                <Logo name="smiley" />
                <span className="sr-only">{markLabel}</span>
              </Link>
            }
            arrow={<Icon name="right" className="site-icon site-menu-arrow" />}
          />
          <LocaleSwitch
            labels={{ label: localeNames("label"), ne: localeNames("ne"), en: localeNames("en") }}
          />
          <ThemeToggle
            labels={{ label: theme("label"), toLight: theme("toLight"), toDark: theme("toDark") }}
          >
            {/* Sun in dark mode (action: go light), moon in light mode. CSS decides. */}
            <Icon name="moon" className="site-icon dark:hidden" />
            <Icon name="sun" className="site-icon hidden dark:block" />
          </ThemeToggle>
          <AccountLink
            labels={{ account: labels.account, unread: labels.unread }}
            icon={<Icon name="user" className="site-icon" />}
            locale={locale}
          />
        </div>
      </div>
    </header>
  );
}
