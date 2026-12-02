/**
 * Abstract manga panel grid used as a stand-in cover until real artwork exists.
 * Pure SVG strokes (no raster image), so it costs nothing for LCP. Decorative only.
 */
const LAYOUTS: readonly (readonly [number, number, number, number][])[] = [
  [
    [6, 6, 88, 40],
    [6, 50, 40, 64],
    [50, 50, 44, 30],
    [50, 84, 44, 30],
  ],
  [
    [6, 6, 52, 54],
    [62, 6, 32, 54],
    [6, 64, 88, 50],
  ],
  [
    [6, 6, 42, 34],
    [52, 6, 42, 34],
    [6, 44, 88, 34],
    [6, 82, 42, 32],
    [52, 82, 42, 32],
  ],
];

function hash(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) h = (h * 31 + value.charCodeAt(i)) >>> 0;
  return h;
}

export function PanelArt({ seed, className = "" }: { seed: string; className?: string }) {
  const layout = LAYOUTS[hash(seed) % LAYOUTS.length] ?? LAYOUTS[0]!;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 120"
      preserveAspectRatio="none"
      className={className}
      fill="none"
      stroke="currentColor"
    >
      {layout.map(([x, y, w, h], i) => (
        <rect
          key={i}
          x={x}
          y={y}
          width={w}
          height={h}
          strokeWidth="1.25"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {/* A few speed lines in the first panel for character. */}
      {layout[0] &&
        [0.25, 0.45, 0.65].map((f) => {
          const [x, y, w, h] = layout[0]!;
          return (
            <path
              key={f}
              d={`M${x + 4} ${y + h * f} H${x + w * (0.5 + f / 2)}`}
              strokeWidth="0.75"
              vectorEffect="non-scaling-stroke"
              opacity="0.6"
            />
          );
        })}
    </svg>
  );
}
