import { Link } from "@/i18n/navigation";
import type { PublicationSummary } from "@/lib/content/types";
import { CardArtwork, type CardArt } from "./CardArtwork";
import { PublicationMeta } from "./PublicationMeta";
import { TypeCover } from "./TypeCover";

/**
 * A portrait cover card (manga and illustrated works, the approved specimens): the cover
 * artwork shown whole, or a typographic cover; then the title and the metadata. A protected
 * work shows only public catalogue fields and never artwork (C7).
 */
export function CoverCard({
  work,
  art,
  headingLevel = 3,
  testId = "cover-card",
}: {
  work: PublicationSummary;
  art?: CardArt;
  headingLevel?: 2 | 3;
  testId?: string;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const artwork = work.isProtected ? undefined : art;
  return (
    <article className="card cover-card" data-testid={testId}>
      <div className="card-art cover-card-art">
        {artwork ? (
          <CardArtwork art={artwork} />
        ) : (
          <TypeCover title={work.title} lang={work.lang} tone={work.lang === "ne" ? 2 : 1} />
        )}
      </div>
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
