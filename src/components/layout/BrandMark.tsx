/**
 * The Author Studio's mark (a dashed circle in the signature scarlet). The reader-facing site
 * shows the owner's artwork (Logo.tsx); the Studio stays unchanged. Decorative.
 */
export function BrandMark() {
  return (
    <span className="site-mark" aria-hidden="true">
      <svg viewBox="0 0 40 40" focusable="false">
        <circle cx="20" cy="20" r="16" />
      </svg>
    </span>
  );
}
