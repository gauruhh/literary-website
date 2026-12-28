import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/Logo";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { isMembersPage, isProtectedReading } from "./schema";

/**
 * The frame of the pages for people who are not signed in (P7-7 A): on wide screens the
 * approved introduction beside the form, on phones the form first. `next` is the reading page the
 * reader came from, already checked.
 */
export async function AuthPage({
  title,
  intro,
  next,
  children,
  links,
  logo = false,
  plain = false,
}: {
  title: string;
  intro?: string | undefined;
  next?: string | undefined;
  children: ReactNode;
  /** The other ways on: another account page each. */
  links?: ReactNode;
  /** The owner's smiley above the title: sign-in and registration. */
  logo?: boolean;
  /** One centred column without the introduction beside it: registration (owner, 2026-12-28). */
  plain?: boolean;
}) {
  const t = await getTranslations("Account");
  const open = next && !isProtectedReading(next) && !isMembersPage(next);
  const guest = open ? next.replace(/^\/(?:ne|en)/, "") : "/";
  return (
    <div className={plain ? "auth auth-plain" : "auth"}>
      {plain ? null : (
        <div className="auth-intro">
          <p className="auth-words">
            {t("words")} <em>{t("wordsReaders")}</em>
          </p>
          <p>{t("publicReading")}</p>
        </div>
      )}
      <section aria-labelledby="account-title" className="auth-card">
        <header className="auth-head">
          {logo ? <Logo name="smiley" className="auth-logo" /> : null}
          <h1 id="account-title">{title}</h1>
          {intro ? <p>{intro}</p> : null}
        </header>
        {children}
        <div className="auth-links">
          {links}
          <Link
            href={guest}
            className={plain ? "scarlet-link" : "text-link"}
            data-testid="continue-guest"
          >
            {plain ? null : <Icon name="book" className="site-icon" />}
            {t("continueGuest")}
          </Link>
        </div>
      </section>
    </div>
  );
}

/** Something that happened before this page (a link that expired, an account now deleted). */
export function PageNotice({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <p role="status" className="access-notice" data-testid={testId}>
      {children}
    </p>
  );
}

/** A text link between the account pages (24 px target); `inline`: inside a sentence, underlined. */
export function AccountLink({
  href,
  inline = false,
  children,
}: {
  href: string;
  inline?: boolean;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={inline ? "account-link underline" : "account-link"}>
      {children}
    </Link>
  );
}
