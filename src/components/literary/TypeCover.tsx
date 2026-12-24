import { FORM_ICON, Icon } from "@/components/ui/Icon";
import type { CollectionTone, LiteraryForm } from "@/lib/content/types";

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
 * specimens). Decorative: the card's own title names it, so the cover never repeats the title
 * (owner, 2026-12-17); a large cover carries the form's icon instead.
 */
export function TypeCover({
  form,
  tone = 1,
  small = false,
}: {
  form?: LiteraryForm;
  tone?: CoverTone;
  small?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`type-cover ${tone === 1 ? "" : `type-cover-${tone}`} ${small ? "type-cover-sm" : ""}`}
    >
      <span className="type-cover-frame">
        {!small && form ? <Icon name={FORM_ICON[form]} className="type-cover-icon" /> : null}
        <span className="type-cover-rule" />
      </span>
    </span>
  );
}
