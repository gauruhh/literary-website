import { getTranslations } from "next-intl/server";
import { CollectionShelf } from "@/components/literary/CollectionShelf";
import { PublicationCard } from "@/components/literary/PublicationCard";
import { PublicationIndex } from "@/components/literary/PublicationIndex";
import { SectionHeading } from "@/components/literary/SectionHeading";
import { CatalogueNotice } from "@/features/catalogue/CatalogueNotice";
import { loadCatalogue } from "@/features/catalogue/queries";
import { LITERARY_FORMS } from "@/lib/content/types";
import { FormDoorways } from "./FormDoorways";

const RECENT = 10;

/** The homepage below the masthead: read at request time from the cached catalogue. */
export async function HomeCatalogue() {
  const catalogue = await loadCatalogue();
  const t = await getTranslations("Home");
  if (!catalogue) return <CatalogueNotice state="unavailable" />;

  const [lead, ...secondary] = catalogue.selected;
  const counts = Object.fromEntries(
    LITERARY_FORMS.map((form) => [form, catalogue.works.filter((w) => w.form === form).length]),
  ) as Record<(typeof LITERARY_FORMS)[number], number>;

  return (
    <>
      {lead ? (
        <section aria-labelledby="selected" className="mt-14 sm:mt-20">
          <SectionHeading id="selected">{t("selected")}</SectionHeading>
          <div className="grid gap-14 lg:grid-cols-12 lg:gap-0">
            <div className="min-w-0 lg:col-span-7 lg:pe-12">
              <PublicationCard work={lead} variant="lead" />
            </div>
            {secondary.length > 0 ? (
              <div className="min-w-0 divide-y divide-parchment lg:col-span-5 lg:border-s lg:border-parchment lg:ps-12">
                {secondary.map((work) => (
                  <div key={work.id} className="py-8 first:pt-0 last:pb-0">
                    <PublicationCard work={work} variant="feature" />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : (
        <p className="mt-14 text-ink-muted" data-testid="home-empty">
          {t("empty")}
        </p>
      )}

      <div className="mt-20 grid gap-16 lg:grid-cols-12 lg:gap-12">
        {catalogue.works.length > 0 ? (
          <section aria-labelledby="recent" className="min-w-0 lg:col-span-7">
            <SectionHeading id="recent">{t("recent")}</SectionHeading>
            <PublicationIndex
              works={catalogue.works.slice(0, RECENT)}
              caption={t("recentCaption")}
            />
          </section>
        ) : null}
        <section
          aria-labelledby="by-form"
          className={`min-w-0 ${catalogue.works.length > 0 ? "lg:col-span-5" : "lg:col-span-12"}`}
        >
          <SectionHeading id="by-form">{t("byForm")}</SectionHeading>
          <FormDoorways counts={counts} />
        </section>
      </div>

      {catalogue.collections.length > 0 ? (
        <section aria-labelledby="collections" className="mt-20">
          <SectionHeading id="collections">{t("collections")}</SectionHeading>
          <CollectionShelf collections={catalogue.collections} label={t("shelfLabel")} />
        </section>
      ) : null}
    </>
  );
}
