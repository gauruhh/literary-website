import type { WorkMedia } from "./queries";

/**
 * A public work's cover (Phase 4 R4): its WebP copies through the publication-aware media
 * route, sized by the browser. The alternative text is the author's; without one the cover is
 * decorative (the title is right beside it).
 *
 * `compact` (P7-5 Batch C): on a PDF work the cover is a small thumbnail, so it never pushes the
 * reader far down the page (at most 12rem tall, whatever its shape). The picture itself is
 * unchanged: same files, same proportions, no cropping.
 *
 * `landing` (P7-5 F): beside the title of a chaptered work, narrow and centred on phones.
 */
export function WorkCover({
  cover,
  locale,
  compact = false,
  landing = false,
}: {
  cover: WorkMedia["cover"];
  locale: "ne" | "en";
  compact?: boolean;
  landing?: boolean;
}) {
  const largest = cover[cover.length - 1];
  if (!largest) return null;
  const alt =
    (locale === "ne" ? largest.alt.ne || largest.alt.en : largest.alt.en || largest.alt.ne) || "";
  return (
    <figure
      className={compact ? "work-cover-compact" : landing ? "work-landing-cover" : "mt-8"}
      data-testid="work-cover"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- served by our own media route */}
      <img
        src={`/media/${largest.id}`}
        srcSet={cover.map((variant) => `/media/${variant.id} ${variant.w}w`).join(", ")}
        sizes={
          compact
            ? "(min-width: 48rem) 8rem, 6rem"
            : landing
              ? "(min-width: 40rem) 13rem, 9rem"
              : "(min-width: 48rem) 24rem, 80vw"
        }
        width={largest.w}
        height={largest.h}
        alt={alt}
        decoding="async"
        // Compact: at most 12rem tall, so even an unusually tall cover never pushes the reader
        // far down; the proportions are kept (both sizes auto), nothing is cropped.
        className={`rounded border border-parchment ${compact ? "h-auto max-h-48 w-auto max-w-full" : "h-auto w-full max-w-sm"}`}
      />
    </figure>
  );
}
