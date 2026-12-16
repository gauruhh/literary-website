/**
 * One outline icon from its path data: a 1.5 stroke in the current text colour, round caps and
 * joins, no fill. Decorative by default (hidden from assistive technology); pass `label` only
 * for an icon that stands alone as content. Client components use this with a named path from
 * ./icon-paths; server components use <Icon name>.
 */
export function Glyph({
  d,
  className = "size-[1.25em]",
  label,
}: {
  d: string;
  className?: string;
  label?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`inline-block shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <path d={d} />
    </svg>
  );
}
