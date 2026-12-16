/** A work's cover or artwork as a card shows it: the image's own size, shown whole. */
export type CardArt = { src: string; width: number; height: number };

/**
 * Original artwork, shown whole (object-fit: contain on the surface): never cropped to the
 * card's shape and never recoloured by the theme. Decorative inside a card, whose title link
 * names it.
 */
export function CardArtwork({ art }: { art: CardArt }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by the site's own media route
    <img
      src={art.src}
      alt=""
      width={art.width}
      height={art.height}
      loading="lazy"
      decoding="async"
    />
  );
}
