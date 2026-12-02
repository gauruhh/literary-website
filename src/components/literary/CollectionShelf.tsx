import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { CollectionSummary, CollectionTone } from "@/lib/content/types";

/* Every tone pairing meets ≥ 4.5:1 in both themes (see tests/unit/contrast.test.ts). */
const TONES: Record<CollectionTone, string> = {
  ink: "bg-ink text-paper",
  sepia: "bg-sepia-text text-paper",
  parchment: "bg-parchment text-ink",
  night: "bg-night text-on-night ring-1 ring-inset ring-parchment",
};

/**
 * Spine thickness grows with the number of works; height grows with the title so it is never
 * clipped (≈0.62rem per character at the spine's type size, plus room for bands and the count).
 */
function spineSize(count: number, title: string) {
  const thickness = Math.min(4.75, 2.6 + count * 0.08);
  const height = Math.min(22, Math.max(12.5, 5 + [...title].length * 0.62));
  return { width: `${thickness}rem`, height: `${height}rem` };
}

type CollectionShelfProps = {
  collections: readonly CollectionSummary[];
  label: string;
};

/**
 * Collections and series as book spines on a shelf. On narrow screens the shelf scrolls
 * sideways; the scroll region is focusable so keyboard users can scroll it too.
 */
export function CollectionShelf({ collections, label }: CollectionShelfProps) {
  const t = useTranslations("Collection");
  const format = useFormatter();

  return (
    <div>
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className="overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:thin]"
      >
        <ul className="flex min-w-max items-end gap-1.5 px-1 pt-4" data-testid="shelf">
          {collections.map((collection) => {
            const { width, height } = spineSize(collection.workCount, collection.title);
            const kind = t(collection.kind);
            const count = t("works", { count: collection.workCount });
            const body = (
              <>
                <span aria-hidden="true" className="mx-2 mt-2 h-px bg-current opacity-50" />
                <span
                  lang={collection.lang}
                  className="spine-title mx-auto my-3 flex-1 font-display text-[1.125rem] leading-none font-semibold"
                >
                  {collection.title}
                </span>
                <span aria-hidden="true" className="mx-2 mb-1 h-px bg-current opacity-50" />
                <span className="mb-2 text-center text-[0.7rem] tabular-nums opacity-90">
                  {format.number(collection.workCount)}
                </span>
              </>
            );
            const spineClass = `flex flex-col rounded-t-[3px] shadow-[inset_-3px_0_0_rgb(0_0_0/0.12)] transition-transform duration-200 motion-safe:hover:-translate-y-2 ${TONES[collection.tone]}`;
            return (
              <li key={collection.id} style={{ width, height }} className="shrink-0">
                {collection.href ? (
                  <Link
                    href={collection.href}
                    aria-label={`${collection.title} (${kind}, ${count})`}
                    className={`${spineClass} h-full no-underline`}
                  >
                    {body}
                  </Link>
                ) : (
                  <div
                    role="img"
                    aria-label={`${collection.title} (${kind}, ${count})`}
                    className={`${spineClass} h-full`}
                  >
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {/* The shelf plank. */}
      <div aria-hidden="true" className="h-2.5 rounded-[1px] border-t-2 border-ink bg-parchment" />
    </div>
  );
}
