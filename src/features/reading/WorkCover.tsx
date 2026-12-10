import type { WorkMedia } from "./queries";

/**
 * A public work's cover (Phase 4 R4): its WebP copies through the publication-aware media
 * route, sized by the browser. The alternative text is the author's; without one the cover is
 * decorative (the title is right beside it).
 */
export function WorkCover({ cover, locale }: { cover: WorkMedia["cover"]; locale: "ne" | "en" }) {
  const largest = cover[cover.length - 1];
  if (!largest) return null;
  const alt =
    (locale === "ne" ? largest.alt.ne || largest.alt.en : largest.alt.en || largest.alt.ne) || "";
  return (
    <figure className="mt-8" data-testid="work-cover">
      {/* eslint-disable-next-line @next/next/no-img-element -- served by our own media route */}
      <img
        src={`/media/${largest.id}`}
        srcSet={cover.map((variant) => `/media/${variant.id} ${variant.w}w`).join(", ")}
        sizes="(min-width: 48rem) 24rem, 80vw"
        width={largest.w}
        height={largest.h}
        alt={alt}
        decoding="async"
        className="h-auto w-full max-w-sm rounded border border-parchment"
      />
    </figure>
  );
}
