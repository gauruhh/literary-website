type OrnamentProps = { className?: string };

/** A small fleuron (three lozenges) used as a section break. Decorative only. */
export function Ornament({ className = "" }: OrnamentProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 72 12"
      width="72"
      height="12"
      className={`block ${className}`}
      fill="currentColor"
    >
      <path d="M0 6h24" stroke="currentColor" strokeWidth="0.75" />
      <path d="M48 6h24" stroke="currentColor" strokeWidth="0.75" />
      <path d="M29 6l3-3 3 3-3 3z" />
      <path d="M33 6l3-4.5 3 4.5-3 4.5z" />
      <path d="M37 6l3-3 3 3-3 3z" />
    </svg>
  );
}
