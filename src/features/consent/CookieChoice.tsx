import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { ConsentIsland } from "./ConsentIsland";

/**
 * The cookie banner and the preferences (the owner's designs 01 and 02, 2026-12-28), at the end of
 * every reader page.
 *
 * - The banner is part of the page's HTML and hidden; ThemeScript asks for it (`data-ask` on
 *   <html>) before the first paint when no choice is kept, so nothing jumps in later. It sticks to
 *   the bottom of the window and comes to rest below the footer, so no last line stays covered.
 * - Everything works by the `data-consent` attributes; ConsentIsland waits for a press and only
 *   then loads what answers it. Until then the two buttons are a plain form.
 * - Showing, closing or ignoring any of it is not a choice and sends nothing.
 */
export function CookieChoice() {
  const t = useTranslations("Consent");
  const locale = useLocale();
  return (
    <>
      <section
        id="cookie-banner"
        className="cookie-banner"
        aria-labelledby="cookie-banner-title"
        data-testid="cookie-banner"
      >
        <form action="/api/cookie-choice" method="post" className="layout-full cookie-banner-inner">
          <div>
            <h2 id="cookie-banner-title">{t("title")}</h2>
            <p>{t("text")}</p>
          </div>
          <PreferencesLink>{t("manage")}</PreferencesLink>
          <div className="cookie-banner-choices">
            <button type="submit" name="choice" value="all" data-consent="all" className="button">
              {t("acceptAll")}
            </button>
            <button
              type="submit"
              name="choice"
              value="essential"
              data-consent="essential"
              className="button"
            >
              {t("essentialOnly")}
            </button>
          </div>
        </form>
      </section>
      <dialog
        id="cookie-preferences"
        className="cookie-preferences"
        aria-labelledby="cookie-preferences-title"
        aria-describedby="cookie-preferences-intro"
        data-testid="cookie-preferences"
      >
        <h2 id="cookie-preferences-title">{t("preferencesTitle")}</h2>
        <button
          type="button"
          className="site-tool cookie-preferences-close"
          aria-label={t("close")}
          data-consent="close"
        >
          <Icon name="close" className="site-icon" />
        </button>
        <p id="cookie-preferences-intro">{t("preferencesIntro")}</p>
        <div className="cookie-kind">
          <h3>{t("essentialTitle")}</h3>
          <span className="cookie-state">{t("alwaysOn")}</span>
          <p>{t("essentialText")}</p>
        </div>
        <div className="cookie-kind">
          <h3 id="cookie-analytics">{t("analyticsTitle")}</h3>
          <span className="cookie-state" aria-hidden="true">
            <span data-when="on">{t("on")}</span>
            <span data-when="off">{t("off")}</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            defaultChecked
            aria-labelledby="cookie-analytics"
            aria-describedby="cookie-analytics-text"
            className="cookie-switch"
          />
          <div id="cookie-analytics-text">
            <p>{t("analyticsText")}</p>
            <p data-when="signal">{t("signal")}</p>
          </div>
        </div>
        <p>
          {/* A plain link: a page opened in place would come up behind the open dialog. */}
          <a href={`/${locale}/privacy`} className="scarlet-link">
            {t("policy")}
          </a>
        </p>
        <button type="button" className="button button-wide" data-consent="save">
          <span data-when="on">{t("acceptAndSave")}</span>
          <span data-when="off">{t("save")}</span>
        </button>
      </dialog>
      <p id="cookie-saved" role="status" className="sr-only" data-saved={t("saved")} />
      <ConsentIsland />
    </>
  );
}

/**
 * Opens the preferences: in the banner, the footer and the privacy policy. Without script nothing
 * optional ever runs, and the link leads to the policy's words about it.
 */
export function PreferencesLink({
  className = "scarlet-link",
  children,
}: {
  /** Empty: the look of its surroundings. */
  className?: string;
  children: string;
}) {
  return (
    <Link href="/privacy#section-1" className={className} data-consent="open" prefetch={false}>
      {children}
    </Link>
  );
}
