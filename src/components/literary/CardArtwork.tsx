/**
 * A work's cover or artwork as a card shows it: the image's own size, shown whole. `srcSet`
 * lists the served copies by width, so a phone loads a small one.
 */
export type CardArt = { src: string; width: number; height: number; srcSet?: string };

/**
 * Original artwork, shown whole (object-fit: contain on the surface): never cropped to the
 * card's shape and never recoloured by the theme. Decorative inside a card, whose title link
 * names it.
 */
export function CardArtwork({ art, sizes }: { art: CardArt; sizes?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by the site's own media route
    <img
      src={art.src}
      srcSet={art.srcSet}
      sizes={art.srcSet ? (sizes ?? "(min-width: 64rem) 25vw, 70vw") : undefined}
      alt=""
      width={art.width}
      height={art.height}
      loading="lazy"
      decoding="async"
    />
  );
}
