import { FORM_ICON, Icon } from "@/components/ui/Icon";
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
          // No artwork: the form's icon, never the title a second time (owner, 2026-12-17).
          <span aria-hidden="true" className="work-tile-type">
            <Icon name={FORM_ICON[work.form]} className="work-tile-icon" />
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
