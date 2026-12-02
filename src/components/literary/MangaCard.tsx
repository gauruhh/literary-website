import { Link } from "@/i18n/navigation";
import type { PublicationSummary } from "@/lib/content/types";
import { PanelArt } from "./PanelArt";
import { PublicationMeta } from "./PublicationMeta";

/** Card for manga and illustrated works: a dark "immersive" cover, then the title. */
export function MangaCard({
  work,
  headingLevel = 3,
}: {
  work: PublicationSummary;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article data-testid="manga-card">
      <div className="relative aspect-[5/6] overflow-hidden rounded-[2px] bg-night text-on-night ring-1 ring-parchment">
        <PanelArt
          seed={work.id}
          className="absolute inset-3 h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)] opacity-70"
        />
      </div>
      <Heading lang={work.lang} className="mt-4 text-2xl text-ink">
        {work.href ? (
          <Link href={work.href} className="no-underline hover:underline">
            {work.title}
          </Link>
        ) : (
          work.title
        )}
      </Heading>
      <PublicationMeta work={work} className="mt-2" />
    </article>
  );
}
