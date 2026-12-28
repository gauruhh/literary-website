import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

type Way = {
  locale: "ne" | "en";
  /** Where the reader returns after signing in (without the locale). */
  returnPath: string;
};

/** The two ways on of every guest prompt, and the way to leave it. */
export async function GuestActions({ locale, returnPath, leave }: Way & { leave: ReactNode }) {
  const t = await getTranslations({ locale, namespace: "Guest" });
  const next = encodeURIComponent(`/${locale}${returnPath}`);
  return (
    <p className="guest-prompt-actions">
      <a href={`/${locale}/account/sign-up?next=${next}`} className="button">
        {t("createAccount")}
      </a>
      <a href={`/${locale}/account/sign-in?next=${next}`} className="button button-quiet">
        {t("signIn")}
      </a>
      {leave}
    </p>
  );
}

/**
 * The guest prompt as part of a page, for what only readers with an account can open: the
 * author's pages elsewhere and the contact form (owner, 2026-12-28). The same panel, words and
 * buttons as the one over a reading page (WorkEnding).
 */
export async function GuestPanel({
  locale,
  returnPath,
  title,
  heading: Heading,
}: Way & { title: string; heading: "h1" | "h2" }) {
  const t = await getTranslations({ locale, namespace: "Guest" });
  return (
    <section aria-labelledby="guest-panel-title" className="guest-prompt" data-testid="guest-panel">
      <Heading id="guest-panel-title" className="guest-prompt-title">
        {title}
      </Heading>
      <p className="guest-prompt-text">{t("membersText")}</p>
      <GuestActions
        locale={locale}
        returnPath={returnPath}
        leave={
          <a href={`/${locale}`} className="text-link guest-prompt-cancel">
            {t("cancel")}
          </a>
        }
      />
    </section>
  );
}
