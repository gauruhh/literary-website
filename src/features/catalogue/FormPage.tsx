import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CollectionCard } from "@/components/literary/CollectionCard";
import { MangaCard } from "@/components/literary/MangaCard";
import { PublicationCard } from "@/components/literary/PublicationCard";
import { SectionHeading } from "@/components/literary/SectionHeading";
import type { LiteraryForm } from "@/lib/content/types";
import { CatalogueNotice } from "./CatalogueNotice";
import { loadCatalogue } from "./queries";
import { VerseSpecimen } from "./VerseSpecimen";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

/**
 * Shared template for the four form landing pages (poetry, stories, writings, manga). The
 * heading is static; the works and collections are read at request time from the cached
 * catalogue (Phase 4 R2).
 */
export function FormPage({ form }: { form: LiteraryForm }) {
  const t = useTranslations("Forms");
  const locale = useLocale();
  const otherLocale = locale === "ne" ? "en" : "ne";

  return (
    <div className="layout-wide">
      <AnalyticsBeacon kind="listing" locale={locale === "en" ? "en" : "ne"} />
      <header className="border-b border-ink pt-12 pb-10 sm:pt-16">
        <h1 className="text-[clamp(3rem,1.8rem+5.5vw,6.5rem)] leading-none text-ink">
          {t(`${form}.title`)}
        </h1>
        <p lang={otherLocale} className="mt-3 font-display text-3xl text-sepia italic">
          {t(`${form}.otherName`)}
        </p>
        <p className="mt-6 max-w-xl text-lg text-ink-muted">{t(`${form}.description`)}</p>
      </header>

      <Suspense fallback={<CatalogueNotice state="loading" />}>
        <FormCatalogue form={form} />
      </Suspense>

      {form === "poetry" && <VerseSpecimen />}
    </div>
  );
}

async function FormCatalogue({ form }: { form: LiteraryForm }) {
  const catalogue = await loadCatalogue();
  const page = await getTranslations("FormPage");
  const home = await getTranslations("Home");
  if (!catalogue) return <CatalogueNotice state="unavailable" />;
  const works = catalogue.works.filter((work) => work.form === form);
  const collections = catalogue.collections.filter((collection) => collection.form === form);

  return (
    <>
      <section aria-labelledby="works" className="mt-14">
        <SectionHeading id="works" aside={home("worksInForm", { count: works.length })}>
          {page("works")}
        </SectionHeading>

        {works.length === 0 ? (
          <p className="text-ink-muted">{page("empty")}</p>
        ) : form === "manga" ? (
          <div className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 min-[120rem]:grid-cols-5">
            {works.map((work) => (
              <MangaCard key={work.id} work={work} />
            ))}
          </div>
        ) : (
          <div className="grid gap-x-14 md:grid-cols-2 xl:grid-cols-3 min-[120rem]:grid-cols-4">
            {works.map((work) => (
              <div key={work.id} className="border-t border-parchment py-10">
                <PublicationCard work={work} variant="feature" showForm={false} />
              </div>
            ))}
          </div>
        )}
      </section>

      {collections.length > 0 && (
        <section aria-labelledby="form-collections" className="mt-16">
          <SectionHeading id="form-collections">{page("collections")}</SectionHeading>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {collections.map((collection, index) => (
              <CollectionCard key={collection.id} collection={collection} index={index} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
