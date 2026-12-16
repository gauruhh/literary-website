import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { PublicationSummary } from "@/lib/content/types";
import { CardArtwork, type CardArt } from "./CardArtwork";
import { FormIndicator } from "./FormIndicator";
import { PublicationMeta } from "./PublicationMeta";
import { TypeCover } from "./TypeCover";

/**
 * A story as a small book (the approved stories catalogue): its cover artwork or a typographic
 * cover, the form, the title and the metadata. A protected work never shows artwork (C7).
 */
export function BookCard({ work, art }: { work: PublicationSummary; art?: CardArt }) {
  const artwork = work.isProtected ? undefined : art;
  return (
    <article className="card book-card" data-testid="book-card">
      {artwork ? (
        <div className="card-art book-card-art">
          <CardArtwork art={artwork} sizes="4.5rem" />
        </div>
      ) : (
        <TypeCover title={work.title} lang={work.lang} tone={work.lang === "ne" ? 2 : 1} small />
      )}
      <div className="min-w-0">
        <FormIndicator form={work.form} />
        <h3 lang={work.lang} className="card-title">
          {work.href ? (
            <Link href={work.href} className="card-link">
              {work.title}
            </Link>
          ) : (
            work.title
          )}
        </h3>
        <PublicationMeta work={work} />
      </div>
      <Icon name="arrow" className="card-arrow" />
    </article>
  );
}
