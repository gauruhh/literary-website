import outline from "@/assets/brand/signature-outline.webp";
import signature from "@/assets/brand/signature.webp";
import smiley from "@/assets/brand/smiley.webp";

/**
 * The owner's original handwritten logos (2026-12-28), as smaller copies of the supplied files
 * (scripts/brand-assets.mjs). Never recoloured, stretched or animated: the red and the cream are
 * the same in both themes. Decorative, because the name always stands beside them or in the
 * link's own label.
 *
 * - `smiley`: the header (36 px, 48 px on wide screens), sign-in and registration (56 px).
 * - `signature`: with the handwriting, on its cream circle (About, 150 px).
 * - `outline`: the footer's transparent artwork; chrome.css adds the dark theme's cream circle.
 */
const FILES = { smiley, signature, outline } as const;

export function Logo({ name, className }: { name: keyof typeof FILES; className?: string }) {
  const { src, width, height } = FILES[name];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small file, already the right size
    <img src={src} width={width} height={height} alt="" className={className} decoding="async" />
  );
}
