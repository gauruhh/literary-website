import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CollectionBar } from "@/components/literary/CollectionBar";
import { SectionHead } from "@/components/literary/SectionHead";
import { FORM_ICON, Icon } from "@/components/ui/Icon";
import { LITERARY_FORMS } from "@/lib/content/types";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";
import { browsableCollections } from "./catalogue";
import { CatalogueNotice } from "./CatalogueNotice";
import { loadCatalogue } from "./queries";

/**
 * The Collections & Series index (D9, owner decisions Q9 and Q10): every published collection
 * and series, grouped by literary form, empty groups hidden, each with its two-line
 * description. The same anonymous, cached catalogue read as the home page; no new data path
 * and no client JavaScript.
 */
export function CollectionsIndex({ locale }: { locale: "ne" | "en" }) {
  const t = useTranslations("CollectionsIndex");
  return (
    <div className="page">
      <AnalyticsBeacon kind="listing" locale={locale} />
      <header className="layout-wide form-heading">
        <Icon name="shelf" className="form-icon" />
        <h1>{t("title")}</h1>
        <p className="page-intro">{t("intro")}</p>
        <span aria-hidden="true" className="rule-accent" />
      </header>
      <Suspense fallback={<CatalogueNotice state="loading" />}>
        <CollectionGroups />
      </Suspense>
    </div>
  );
}

async function CollectionGroups() {
  const catalogue = await loadCatalogue();
  const t = await getTranslations("CollectionsIndex");
  const nav = await getTranslations("Nav");
  if (!catalogue) return <CatalogueNotice state="unavailable" />;
  const groups = LITERARY_FORMS.map((form) => ({
    form,
    collections: browsableCollections(catalogue.collections).filter(
      (collection) => collection.form === form,
    ),
  })).filter((group) => group.collections.length > 0);

  if (groups.length === 0) {
    return (
      <p className="layout-wide empty-state" data-testid="collections-empty">
        {t("empty")}
      </p>
    );
  }
  return (
    <div className="layout-wide" data-testid="collections-index">
      {groups.map(({ form, collections }) => (
        <section
          key={form}
          aria-labelledby={`group-${form}`}
          className="collection-group"
          data-testid={`collections-${form}`}
        >
          <SectionHead id={`group-${form}`}>
            <Icon name={FORM_ICON[form]} className="site-icon" />
            {nav(form)}
          </SectionHead>
          <div className="collection-bars">
            {collections.map((collection) => (
              <CollectionBar key={collection.id} collection={collection} description />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
