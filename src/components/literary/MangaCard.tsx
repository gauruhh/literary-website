import type { PublicationSummary } from "@/lib/content/types";
import { CoverCard } from "./CoverCard";
import type { CardArt } from "./CardArtwork";

/** Manga and illustrated works in catalogues and search: the shared cover card (P7-3). */
export function MangaCard({
  work,
  art,
  headingLevel = 3,
}: {
  work: PublicationSummary;
  art?: CardArt;
  headingLevel?: 2 | 3;
}) {
  return <CoverCard work={work} art={art} headingLevel={headingLevel} testId="manga-card" />;
}
