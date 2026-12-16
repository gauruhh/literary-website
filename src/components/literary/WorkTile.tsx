import { Link } from "@/i18n/navigation";
import type { PublicationSummary } from "@/lib/content/types";
import { CardArtwork, type CardArt } from "./CardArtwork";
import { FormIndicator } from "./FormIndicator";
import { PublicationMeta } from "./PublicationMeta";

/**
 * A published work as a tile (the approved specimens; home and catalogues use it from P7-4):
 * its artwork or a typographic panel, the form, the title and the metadata. A protected work
 * shows only public catalogue fields and never artwork (C7).
 */
export function WorkTile({
  work,
  art,
  headingLevel = 3,
}: {
  work: PublicationSummary;
  art?: CardArt;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const artwork = work.isProtected ? undefined : art;
  return (
    <article className="card work-tile" data-testid="work-tile">
      <div className="card-art work-tile-art">
        {artwork ? (
          <CardArtwork art={artwork} />
        ) : (
          <span aria-hidden="true" className="work-tile-type" lang={work.lang}>
            {work.title}
          </span>
        )}
      </div>
      <FormIndicator form={work.form} />
      <Heading lang={work.lang} className="card-title">
        {work.href ? (
          <Link href={work.href} className="card-link">
            {work.title}
          </Link>
        ) : (
          work.title
        )}
      </Heading>
      <PublicationMeta work={work} />
    </article>
  );
}
