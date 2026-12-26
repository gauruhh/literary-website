import { Glyph } from "./Glyph";
import { user } from "./icon-paths";

/**
 * A reader's picture, or the first letter of their name (P7-7 B). Decorative: the name stands
 * beside it. The letter is always drawn and the picture lies over it, so a picture that is still
 * loading, was removed or cannot be reached leaves the letter, without any script.
 */
export function Avatar({
  src,
  initial,
  size,
}: {
  src: string | null;
  initial: string | null;
  size: "small" | "medium" | "large";
}) {
  return (
    <span className="avatar" data-size={size} aria-hidden="true">
      {initial}
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small WebP, already the right size
        <img src={src} alt="" width={96} height={96} loading="lazy" decoding="async" />
      ) : null}
    </span>
  );
}

/** The empty picture beside a visitor's field: nobody in particular. */
export function NoAvatar() {
  return (
    <span className="avatar" data-size="small" data-empty="" aria-hidden="true">
      <Glyph d={user} className="avatar-none" />
    </span>
  );
}
