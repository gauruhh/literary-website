import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { PublicationSummary } from "@/lib/content/types";
import { CardArtwork, type CardArt } from "./CardArtwork";
import { PublicationMeta } from "./PublicationMeta";
import { TypeCover } from "./TypeCover";
import { VerseBlock } from "./VerseBlock";
import { firstStanza } from "@/features/catalogue/catalogue";

/**
 * The latest work of a form, as one dedicated feature (the approved catalogue specimens):
 * artwork at the start (stories, manga) or the end (writings), none for poetry. Its opening
 * (verse keeps its lines and indentation) or the owner's description, the metadata, and a
 * "Read" link. A protected work shows only its public catalogue fields and the lock (C7).
 */
export function FeatureWork({
  work,
  art,
  artSide,
}: {
  work: PublicationSummary;
  art?: CardArt;
  artSide: "start" | "end" | "none";
}) {
  const page = useTranslations("FormPage");
  const artwork = work.isProtected ? undefined : art;
  const portrait = work.form === "manga";
  return (
    <article
      className={`feature feature-${artSide} ${portrait ? "feature-portrait" : ""}`}
      data-testid="feature-work"
    >
      {artSide !== "none" ? (
        <div className="feature-art">
          {artwork ? (
            <CardArtwork art={artwork} sizes="(min-width: 48rem) 40vw, 16rem" />
          ) : (
            <TypeCover form={work.form} tone={2} />
          )}
        </div>
      ) : null}
      <div className="feature-text">
        <p className="card-kicker card-kicker-accent">{page(`latest.${work.form}`)}</p>
        <h2 lang={work.lang} className="feature-title">
          {work.title}
        </h2>
        {work.form === "poetry" && !work.isProtected && work.opening.length > 0 ? (
          <VerseBlock
            lang={work.lang}
            stanzas={[firstStanza(work.opening).slice(0, 4)]}
            className="feature-desc"
          />
        ) : work.opening.length > 0 ? (
          <p lang={work.lang} className="feature-desc clamp-3">
            {work.opening.join(" ")}
          </p>
        ) : null}
        <PublicationMeta work={work} />
        {work.href ? (
          <Link href={work.href} className="button">
            {page("read")}
            <span className="sr-only">: {work.title}</span>
            <Icon name="right" className="site-icon" />
          </Link>
        ) : null}
      </div>
    </article>
  );
}
