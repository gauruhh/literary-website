import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { PreferencesLink } from "@/features/consent/CookieChoice";
import { Link } from "@/i18n/navigation";
import { PolicyContents } from "./PolicyContents";
import { pieces, policy, type PolicyName } from "./policy";

const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/**
 * The privacy policy and the terms of use (the owner's designs 03 and 04, 2026-12-28): the whole
 * draft, visibly marked as one, with its own first bold paragraph as the summary. The places the
 * text names in bold (Help & Support, Cookie preferences, Account → Privacy) are links to them.
 */
export async function PolicyPage({ name, locale }: { name: PolicyName; locale: "en" | "ne" }) {
  const t = await getTranslations("Legal");
  const { status, intro, glance, sections } = policy(name, locale);

  const ways: Record<string, (words: string) => ReactNode> = {
    [t("wordsHelp")]: (words) => <Link href="/help">{words}</Link>,
    [t("wordsCookies")]: (words) => <PreferencesLink className="">{words}</PreferencesLink>,
    [t("wordsAccount")]: (words) => <Link href="/account/privacy">{words}</Link>,
  };
  const rich = (text: string) =>
    pieces(text).map(({ words, bold }, index) =>
      bold ? <strong key={index}>{ways[words]?.(words) ?? words}</strong> : words,
    );

  return (
    <article className="policy" aria-labelledby="policy-title" data-testid="legal">
      <header className="policy-head">
        <h1 id="policy-title">{t(`${name}Title`)}</h1>
        <p data-testid="policy-status">{status}</p>
      </header>
      <div className="policy-side">
        <PolicyContents
          title={t("onThisPage")}
          sections={NUMBERS.map((number) => t(`${name}${number}`))}
        />
        <p className="policy-ways">
          {name === "privacy" ? (
            <PreferencesLink>{t("wordsCookies")}</PreferencesLink>
          ) : (
            <Link href="/privacy" className="scarlet-link">
              {t("privacyTitle")}
            </Link>
          )}
          <Link href="/help" className="scarlet-link">
            {t("wordsHelp")}
          </Link>
        </p>
      </div>
      <div className="policy-text">
        <p>{rich(intro)}</p>
        <section className="notice-box" aria-labelledby="policy-glance">
          <h2 id="policy-glance">{t("glance")}</h2>
          <p>{rich(glance)}</p>
        </section>
        {sections.map((section, index) => (
          <section
            key={section.title}
            id={`section-${index + 1}`}
            className="policy-section"
            aria-labelledby={`section-${index + 1}-title`}
          >
            <h2 id={`section-${index + 1}-title`}>{section.title}</h2>
            {section.blocks.map((block, at) =>
              block.kind === "list" ? (
                <ul key={at}>
                  {block.items.map((item) => (
                    <li key={item}>{rich(item)}</li>
                  ))}
                </ul>
              ) : block.kind === "heading" ? (
                <h3 key={at}>{block.text}</h3>
              ) : (
                <p key={at}>{rich(block.text)}</p>
              ),
            )}
            {index === 0 ? (
              <p>
                {name === "privacy" ? (
                  <PreferencesLink>{t("manageCookies")}</PreferencesLink>
                ) : (
                  <Link href="/privacy" className="scarlet-link">
                    {t("readPrivacy")}
                  </Link>
                )}
              </p>
            ) : null}
          </section>
        ))}
      </div>
    </article>
  );
}
