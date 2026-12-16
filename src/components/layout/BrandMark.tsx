/**
 * The logo and signature location. A temporary placeholder (a dashed circle in the signature
 * scarlet) until the owner supplies the original artwork; decorative, so the link or text next
 * to it carries the name.
 */
export function BrandMark({ large = false }: { large?: boolean }) {
  return (
    <span className={`site-mark ${large ? "site-mark-lg" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 40 40" focusable="false">
        <circle cx="20" cy="20" r="16" />
      </svg>
    </span>
  );
}
