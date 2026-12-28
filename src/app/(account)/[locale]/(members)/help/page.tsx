import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Icon, type IconName } from "@/components/ui/Icon";
import { TOPICS, type Topic } from "@/features/help/topics";
import { Link } from "@/i18n/navigation";

/**
 * Help & Support (/ne/help, /en/help; the owner's design 05, 2026-12-28), for everyone, signed in
 * or not. It shares the account's frame only for its strict policy and because what is typed in
 * its forms must never be cached.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Help");
  return { title: t("title"), description: t("intro") };
}

const ICONS: Record<Topic, IconName> = {
  account: "lock",
  privacy: "shieldCheck",
  copyright: "copyright",
  safety: "flag",
};

export default async function HelpPage() {
  const t = await getTranslations("Help");
  return (
    <section className="focused help" aria-labelledby="help-title">
      <h1 id="help-title">{t("title")}</h1>
      <p className="focused-intro">{t("intro")}</p>
      <ul className="help-topics">
        {TOPICS.map((topic) => (
          <li key={topic}>
            <Link href={`/help/${topic}`} aria-describedby={`help-${topic}`}>
              <Icon name={ICONS[topic]} className="site-icon" />
              <span>{t(`${topic}Title`)}</span>
              <Icon name="chevron" className="site-icon" />
            </Link>
            <p id={`help-${topic}`}>{t(`${topic}Text`)}</p>
          </li>
        ))}
      </ul>
      <h2>{t("writeTitle")}</h2>
      <p className="focused-intro">{t("writeText")}</p>
      <p>
        <Link href="/contact" className="scarlet-link">
          {t("writeLink")}
          <Icon name="right" className="site-icon" />
        </Link>
      </p>
    </section>
  );
}
