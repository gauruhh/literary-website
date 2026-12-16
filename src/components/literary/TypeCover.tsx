import type { CollectionTone, ContentLang } from "@/lib/content/types";

export type CoverTone = 1 | 2 | 3;

/** A collection's catalogue tone as one of the three cover colours. */
export const COVER_TONE: Record<CollectionTone, CoverTone> = {
  ink: 1,
  sepia: 2,
  parchment: 3,
  night: 1,
};

/**
 * A book-like typographic cover for a work or collection without artwork (the approved
 * specimens). Decorative: the card's title link names it. Small covers show no title.
 */
export function TypeCover({
  title,
  lang,
  tone = 1,
  small = false,
}: {
  title: string;
  lang: ContentLang;
  tone?: CoverTone;
  small?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`type-cover ${tone === 1 ? "" : `type-cover-${tone}`} ${small ? "type-cover-sm" : ""}`}
    >
      <span className="type-cover-frame">
        {!small && (
          <span className="type-cover-title" lang={lang}>
            {title}
          </span>
        )}
        <span className="type-cover-rule" />
      </span>
    </span>
  );
}
