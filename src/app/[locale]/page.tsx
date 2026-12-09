import { useLocale, useTranslations } from "next-intl";
import { CollectionShelf } from "@/components/literary/CollectionShelf";
import { PublicationCard } from "@/components/literary/PublicationCard";
import { PublicationIndex } from "@/components/literary/PublicationIndex";
import { SectionHeading } from "@/components/literary/SectionHeading";
import { siteConfig } from "@/config/site";
import { FormDoorways } from "@/features/home/FormDoorways";
import { getCollections, getRecentWorks, getSelectedWorks } from "@/lib/content/placeholder";

export default function HomePage() {
  const locale = useLocale();
  const t = useTranslations("Home");
  const meta = useTranslations("Meta");

  const [lead, ...secondary] = getSelectedWorks();
  const recent = getRecentWorks(10);
  const collections = getCollections();

  return (
    <div>
      {/* Masthead: full width (hero) */}
      <section aria-labelledby="masthead" className="layout-full pt-8 sm:pt-12">
        <div className="rule-double" />
        <div className="smallcaps flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2 text-sm text-ink-muted">
          <span>{t("issue", { number: 0 })}</span>
          <span className="hidden sm:inline">{t("forms")}</span>
        </div>
        <h1
          id="masthead"
          className="py-6 text-center text-[clamp(3.25rem,1.2rem+9vw,8.75rem)] leading-[0.95] tracking-[-0.02em] text-ink sm:py-10"
        >
          {siteConfig.name[locale]}
        </h1>
        {siteConfig.nameIsPlaceholder && (
          <p className="-mt-2 mb-4 text-center text-sm text-ink-muted sm:-mt-5">
            ({meta("placeholderName")})
          </p>
        )}
        <div className="border-t border-ink" />
      </section>

      <div className="layout-wide">
        {/* Selected */}
        {lead && (
          <section aria-labelledby="selected" className="mt-14 sm:mt-20">
            <SectionHeading id="selected">{t("selected")}</SectionHeading>
            <div className="grid gap-14 lg:grid-cols-12 lg:gap-0">
              <div className="lg:col-span-7 lg:pe-12">
                <PublicationCard work={lead} variant="lead" />
              </div>
              <div className="divide-y divide-parchment lg:col-span-5 lg:border-s lg:border-parchment lg:ps-12">
                {secondary.map((work) => (
                  <div key={work.id} className="py-8 first:pt-0 last:pb-0">
                    <PublicationCard work={work} variant="feature" />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Recent + forms */}
        <div className="mt-20 grid gap-16 lg:grid-cols-12 lg:gap-12">
          <section aria-labelledby="recent" className="lg:col-span-7">
            <SectionHeading id="recent">{t("recent")}</SectionHeading>
            <PublicationIndex works={recent} caption={t("recentCaption")} />
          </section>
          <section aria-labelledby="by-form" className="lg:col-span-5">
            <SectionHeading id="by-form">{t("byForm")}</SectionHeading>
            <FormDoorways />
          </section>
        </div>

        {/* Collections shelf */}
        <section aria-labelledby="collections" className="mt-20">
          <SectionHeading id="collections">{t("collections")}</SectionHeading>
          <CollectionShelf collections={collections} label={t("shelfLabel")} />
        </section>
      </div>
    </div>
  );
}
