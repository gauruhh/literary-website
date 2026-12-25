import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { Reader } from "./account-data";
import { signOut } from "./actions";
import { initialOf } from "./initial";
import { OWN_AVATAR } from "./avatar-address";

const SECTIONS = [
  { key: "profileTitle", href: "/account", icon: "user" },
  { key: "preferencesTitle", href: "/account/preferences", icon: "sliders" },
  { key: "protectedTitle", href: "/account/protected-works", icon: "lock" },
  { key: "securityTitle", href: "/account/security", icon: "eye" },
  { key: "privacyTitle", href: "/account/privacy", icon: "info" },
] as const satisfies readonly { key: string; href: string; icon: IconName }[];

/**
 * The reader's private account (P7-7 B, ACCT-01): who is signed in and the sections, beside the
 * chosen section on wide screens and above it on phones. Every section is its own page, so it has
 * an address, a title and only its own data, and works without script. The email address is shown
 * on the reader's own profile page and nowhere else.
 */
export async function AccountShell({
  locale,
  reader,
  section,
  notice,
  children,
}: {
  locale: string;
  reader: Reader;
  section: (typeof SECTIONS)[number]["key"];
  notice?: ReactNode;
  children: ReactNode;
}) {
  const t = await getTranslations("Account");
  return (
    <div className="account">
      <h1 className="account-title">{t("yourAccount")}</h1>
      <div className="account-side">
        <p className="account-who">
          <Avatar
            src={reader.hasAvatar ? OWN_AVATAR : null}
            initial={initialOf(reader.displayName)}
            size="medium"
          />
          <span>
            <strong>{reader.displayName}</strong>
            <span>{t("personalAccount")}</span>
          </span>
        </p>
        <nav aria-label={t("sections")} className="account-nav">
          <ul>
            {SECTIONS.map(({ key, href, icon }) => (
              <li key={key}>
                <Link href={href} aria-current={key === section ? "page" : undefined}>
                  <Icon name={icon} className="site-icon" />
                  {t(key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form action={signOut}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className="account-sign-out">
            <Icon name="left" className="site-icon" />
            {t("signOut")}
          </button>
        </form>
      </div>
      <div className="account-main">
        {notice}
        <section aria-labelledby="account-section">
          <h2 id="account-section">{t(section)}</h2>
          {children}
        </section>
      </div>
    </div>
  );
}
