import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import type { CollectionNeighbours } from "./queries";
import { textLang } from "./WorkText";

const SHOWN = 2;

/**
 * One quiet line in a work's opening (Phase 7 P7-5 F, COL-07, COL-08): the public collections
 * and series that hold it, at most two by name. Read next lists them all. A protected work has
 * none here: its membership is not readable (C7).
 */
export async function Membership({
  collections,
  locale,
}: {
  collections: readonly CollectionNeighbours[];
  locale: "ne" | "en";
}) {
  if (collections.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "Reading" });
  const rest = collections.length - SHOWN;
  return (
    <p className="work-membership" data-testid="membership">
      <Icon name="list" className="site-icon" />
      <span>
        {t("inCollections")}{" "}
        {collections.slice(0, SHOWN).map((collection, index) => (
          <span key={collection.slug}>
            {index > 0 ? ", " : null}
            <Link href={`/collections/${collection.slug}`} lang={textLang(collection.lang)}>
              {collection.title}
            </Link>
          </span>
        ))}
        {rest > 0 ? ` ${t("andMore", { count: toLocaleDigits(rest, locale) })}` : null}
      </span>
    </p>
  );
}
