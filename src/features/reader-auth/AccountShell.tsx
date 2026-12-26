import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { Reader } from "./account-data";
import { signOut } from "./actions";
import { initialOf } from "./initial";
import { OwnAvatar } from "./OwnAvatar";

const SECTIONS = [
  { key: "profileTitle", href: "/account", icon: "user" },
  { key: "preferencesTitle", href: "/account/preferences", icon: "knobs" },
  { key: "protectedTitle", href: "/account/protected-works", icon: "lock" },
  { key: "securityTitle", href: "/account/security", icon: "shield" },
  { key: "privacyTitle", href: "/account/privacy", icon: "eye" },
] as const satisfies readonly { key: string; href: string; icon: IconName }[];

const EDIT = "/account/profile";

/**
 * The reader's private account (P7-7 B, ACCT-01; phones redesigned 2026-12-26 with the owner).
 *
 * - Phones and tablets: `/account` is the way in (picture, name, one row for each section, Sign
 *   out); every section is a page of its own that shows only itself and the way back.
 * - Wide screens: who is signed in and the sections stay beside the chosen one; `/account` shows
 *   the profile there, so nothing is one step further away.
 *
 * One page of HTML serves both; CSS (account.css) decides what a width shows. Every section has
 * an address, a title and only its own data, and works without script. The email address is shown
 * on the reader's own pages and nowhere else.
 */
export async function AccountShell({
  locale,
  reader,
  section,
  hub = false,
  title,
  notice,
  children,
}: {
  locale: string;
  reader: Reader;
  section: (typeof SECTIONS)[number]["key"];
  /** The account's first page. */
  hub?: boolean;
  /** The page's heading, when it is not the section's own name. */
  title?: string;
  notice?: ReactNode;
  children: ReactNode;
}) {
  const t = await getTranslations("Account");
  // Each page has one main heading: the account's on its first page, elsewhere the section's.
  const AccountTitle = hub ? "h1" : "p";
  const SectionTitle = hub ? "h2" : "h1";
  return (
    <div className="account" data-hub={hub ? "" : undefined}>
      <AccountTitle className="account-title">{t("yourAccount")}</AccountTitle>
      <div className="account-side">
        <div className="account-who">
          <span className="account-picture">
            <OwnAvatar
              has={reader.hasAvatar}
              initial={initialOf(reader.displayName)}
              size="medium"
            />
            <Link href={EDIT} className="account-camera" aria-label={t("changePicture")}>
              <Icon name="camera" className="site-icon" />
            </Link>
          </span>
          <p>
            <strong>{reader.displayName}</strong>
            <span>{t("personalAccount")}</span>
          </p>
          <Link href={EDIT} className="button account-edit">
            {t("editProfile")}
          </Link>
        </div>
        <nav aria-label={t("sections")} className="account-nav">
          <ul>
            {SECTIONS.map(({ key, href, icon }) => (
              <li key={key} data-section={key}>
                <Link href={href} aria-current={key === section ? "page" : undefined}>
                  <Icon name={icon} className="site-icon" />
                  <span>{t(key)}</span>
                  <Icon name="chevron" className="site-icon account-chevron" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form action={signOut} className="account-leave">
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className="account-sign-out">
            <Icon name="signOut" className="site-icon" />
            {t("signOut")}
          </button>
        </form>
      </div>
      <div className="account-main">
        {hub ? null : (
          <Link
            href="/account"
            className="account-back"
            aria-label={t("backToAccount")}
            data-testid="account-back"
          >
            <Icon name="left" className="site-icon" />
            {t("title")}
          </Link>
        )}
        {notice}
        <section aria-labelledby="account-section">
          <SectionTitle id="account-section" className="account-heading">
            {title ?? t(section)}
          </SectionTitle>
          {children}
        </section>
      </div>
    </div>
  );
}
