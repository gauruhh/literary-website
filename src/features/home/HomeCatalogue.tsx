import { getLocale, getTranslations } from "next-intl/server";
import { BrowseForms } from "@/components/literary/BrowseForms";
import { CollectionBar } from "@/components/literary/CollectionBar";
import { Emph } from "@/components/literary/Emph";
import { IndexRow } from "@/components/literary/IndexRow";
import { RowControls } from "@/components/literary/RowControls";
import { SectionHead } from "@/components/literary/SectionHead";
import { WorkTile } from "@/components/literary/WorkTile";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { browsableCollections } from "@/features/catalogue/catalogue";
import { CatalogueNotice } from "@/features/catalogue/CatalogueNotice";
import { cardArts } from "@/features/catalogue/covers";
import { loadCatalogue } from "@/features/catalogue/queries";

/** Recently published: the four newest works, whatever their form (owner, P7-4). */
const RECENT = 4;
/** Collections & Series on the home page; the index lists them all (D9). */
const HOME_COLLECTIONS = 3;

/**
 * The home page below the introduction (the approved home specimen), read at request time from
 * the cached catalogue: recently published, the author's favourites (D3: only when the author
 * has chosen some), browse by form, and collections and series.
 */
export async function HomeCatalogue() {
  const catalogue = await loadCatalogue();
  const t = await getTranslations("Home");
  const locale = await getLocale();
  if (!catalogue) return <CatalogueNotice state="unavailable" />;

  const recent = catalogue.works.slice(0, RECENT);
  const collections = browsableCollections(catalogue.collections);
  const art = await cardArts(recent);

  return (
    <>
      {recent.length > 0 ? (
        <section aria-labelledby="recent" className="layout-wide" data-testid="home-recent">
          <SectionHead
            id="recent"
            action={
              <Link href="/latest" className="text-link">
                {t("viewAll")}
                <Icon name="right" className="site-icon" />
              </Link>
            }
          >
            {t("recent")}
          </SectionHead>
          <ul id="recent-works" className="tile-row">
            {recent.map((work) => (
              <li key={work.id}>
                <WorkTile work={work} art={art.get(work.id)} />
              </li>
            ))}
          </ul>
          <RowControls
            rowId="recent-works"
            labels={{ previous: t("rowPrevious"), next: t("rowNext") }}
            icons={{
              previous: <Icon name="left" className="site-icon" />,
              next: <Icon name="right" className="site-icon" />,
            }}
          />
        </section>
      ) : (
        <p className="layout-wide empty-state" data-testid="home-empty">
          {t("empty")}
        </p>
      )}

      {catalogue.selected.length > 0 ? (
        <section aria-labelledby="favourites" className="layout-wide" data-testid="favourites">
          <div className="favourites">
            <div>
              <p className="card-kicker card-kicker-accent">{t("favouritesKicker")}</p>
              <h2 id="favourites" className="favourites-title">
                <Emph text={t("favourites")} />
              </h2>
              <p className="page-intro">{t("favouritesIntro")}</p>
            </div>
            <ol>
              {catalogue.selected.map((work, index) => (
                <IndexRow key={work.id} work={work} n={index + 1} locale={locale} formOnly />
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="by-form" className="layout-wide">
        <SectionHead id="by-form">{t("byForm")}</SectionHead>
        <BrowseForms />
      </section>

      {collections.length > 0 ? (
        <section aria-labelledby="collections" className="layout-wide">
          <SectionHead
            id="collections"
            action={
              <Link href="/collections" className="text-link">
                {t("exploreCollections")}
                <Icon name="right" className="site-icon" />
              </Link>
            }
          >
            {t("collections")}
          </SectionHead>
          <div className="collection-bars">
            {collections.slice(0, HOME_COLLECTIONS).map((collection) => (
              <CollectionBar key={collection.id} collection={collection} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
