import { useLocale, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BookCard } from "@/components/literary/BookCard";
import { BrowseForms } from "@/components/literary/BrowseForms";
import { CollectionBar } from "@/components/literary/CollectionBar";
import { CoverCard } from "@/components/literary/CoverCard";
import { EntryCard } from "@/components/literary/EntryCard";
import { FeatureWork } from "@/components/literary/FeatureWork";
import { IndexRow } from "@/components/literary/IndexRow";
import { SectionHead } from "@/components/literary/SectionHead";
import { FORM_ICON, Icon } from "@/components/ui/Icon";
import type { LiteraryForm } from "@/lib/content/types";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";
import { browsableCollections, poemPreview } from "./catalogue";
import { CatalogueNotice } from "./CatalogueNotice";
import { cardArts } from "./covers";
import { loadCatalogue } from "./queries";

/** Where the latest work's artwork sits (the approved catalogue specimens). */
const ART_SIDE: Record<LiteraryForm, "start" | "end" | "none"> = {
  poetry: "none",
  stories: "start",
  writings: "end",
  manga: "start",
};

/**
 * The four catalogue pages (Phase 7 P7-4, the approved specimens): a compact heading with the
 * form's icon and its name in the other language, then, read at request time from the cached
 * catalogue (Phase 4 R2), the latest work as a feature, the other works in the form's own
 * listing, and the form's collections and series. No reactions or comments on cards.
 */
export function FormPage({ form }: { form: LiteraryForm }) {
  const t = useTranslations("Forms");
  const locale = useLocale();
  const otherLocale = locale === "ne" ? "en" : "ne";

  return (
    <div className="page">
      <AnalyticsBeacon kind="listing" locale={locale === "en" ? "en" : "ne"} />
      <header className="layout-wide form-heading">
        <Icon name={FORM_ICON[form]} className="form-icon" />
        <div>
          <h1>{t(`${form}.title`)}</h1>
          <p lang={otherLocale} className="form-other">
            {t(`${form}.otherName`)}
          </p>
        </div>
        <p className="page-intro">{t(`${form}.description`)}</p>
        <span aria-hidden="true" className="rule-accent" />
      </header>

      <Suspense fallback={<CatalogueNotice state="loading" />}>
        <FormCatalogue form={form} />
      </Suspense>
    </div>
  );
}

async function FormCatalogue({ form }: { form: LiteraryForm }) {
  const catalogue = await loadCatalogue();
  const page = await getTranslations("FormPage");
  const locale = await getLocale();
  if (!catalogue) return <CatalogueNotice state="unavailable" />;
  const works = catalogue.works.filter((work) => work.form === form);
  const collections = browsableCollections(catalogue.collections).filter(
    (collection) => collection.form === form,
  );
  const [latest, ...rest] = works;
  // Artwork only where the listing shows it: the feature, story books and manga covers.
  const art = await cardArts(form === "poetry" || form === "writings" ? works.slice(0, 1) : works);

  return (
    <>
      {latest ? (
        <section aria-label={page(`latest.${form}`)} className="layout-wide">
          <FeatureWork work={latest} art={art.get(latest.id)} artSide={ART_SIDE[form]} />
        </section>
      ) : (
        <section className="layout-wide" data-testid="form-empty">
          <p className="empty-state">{page("empty")}</p>
          <p className="empty-state">{page("emptyBrowse")}</p>
          <BrowseForms compact except={form} />
        </section>
      )}

      {rest.length > 0 ? (
        <section aria-labelledby="works" className="layout-wide" data-testid="form-works">
          <SectionHead id="works">{page(`explore.${form}`)}</SectionHead>
          {form === "poetry" ? (
            <ol>
              {rest.map((work, index) => (
                <IndexRow
                  key={work.id}
                  work={work}
                  n={index + 1}
                  locale={locale}
                  preview={poemPreview(work)}
                />
              ))}
            </ol>
          ) : form === "stories" ? (
            <div className="book-list">
              {rest.map((work) => (
                <BookCard key={work.id} work={work} art={art.get(work.id)} />
              ))}
            </div>
          ) : form === "writings" ? (
            <div className="entry-list">
              {rest.map((work) => (
                <EntryCard key={work.id} work={work} />
              ))}
            </div>
          ) : (
            <div className={`cover-grid ${rest.length < 3 ? "cover-grid-few" : ""}`}>
              {rest.map((work) => (
                <CoverCard key={work.id} work={work} art={art.get(work.id)} testId="manga-card" />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {collections.length > 0 ? (
        <section aria-labelledby="form-collections" className="layout-wide">
          <SectionHead id="form-collections">{page("collections")}</SectionHead>
          <div className="collection-bars">
            {collections.map((collection) => (
              <CollectionBar key={collection.id} collection={collection} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
