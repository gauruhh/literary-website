import { formatCount, niceMax } from "./report";

const W = 640;
const H = 180;
const PAD = { top: 12, right: 8, bottom: 24, left: 44 };

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const fullDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const dateOf = (iso: string) => new Date(`${iso}T00:00:00Z`);

/**
 * One measure per day as columns (hand-written SVG, no library; plan section 1). One series per
 * chart, so no legend: the heading names it. The chart has an accessible name and a text
 * summary; the same numbers are in the table below it (keyboard and screen-reader access), and
 * each column has a native tooltip. Visual refinement is Phase 7.
 */
export function DayChart({
  id,
  title,
  data,
}: {
  id: string;
  title: string;
  data: { day: string; value: number }[];
}) {
  const total = data.reduce((sum, point) => sum + point.value, 0);
  const peak = data.reduce<{ day: string; value: number } | null>(
    (best, point) => (best === null || point.value > best.value ? point : best),
    null,
  );
  const max = niceMax(peak?.value ?? 0);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(data.length, 1);
  const barW = Math.max(1, Math.min(24, slot - 2));
  const y = (value: number) => PAD.top + plotH - (value / max) * plotH;
  const summary =
    total === 0
      ? "Nothing counted in this period."
      : `${formatCount(total)} in total; the highest day was ${fullDate.format(dateOf(peak!.day))} with ${formatCount(peak!.value)}.`;

  return (
    <figure className="space-y-2" aria-labelledby={`${id}-title`} data-testid={`chart-${id}`}>
      <figcaption>
        <h3 id={`${id}-title`} className="text-lg">
          {title}
        </h3>
        <p id={`${id}-summary`} className="text-sm text-ink-muted">
          {summary}
        </p>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-labelledby={`${id}-title ${id}-summary`}
      >
        {[0, max / 2, max].map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              className="stroke-parchment"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 6}
              y={y(tick)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-ink-muted text-[11px]"
            >
              {formatCount(tick)}
            </text>
          </g>
        ))}
        {data.map((point, index) => {
          const height = PAD.top + plotH - y(point.value);
          const x = PAD.left + index * slot + (slot - barW) / 2;
          const r = barW >= 8 ? 4 : 0;
          const top = y(point.value);
          // Rounded data end, square at the baseline.
          const d =
            height <= 0
              ? ""
              : r > 0 && height > r
                ? `M${x},${top + height}V${top + r}Q${x},${top} ${x + r},${top}H${x + barW - r}Q${x + barW},${top} ${x + barW},${top + r}V${top + height}Z`
                : `M${x},${top + height}V${top}H${x + barW}V${top + height}Z`;
          return (
            <g key={point.day}>
              {d ? <path d={d} className="fill-sepia" /> : null}
              {/* A taller hit area than the column, for the tooltip. */}
              <rect
                x={PAD.left + index * slot}
                y={PAD.top}
                width={slot}
                height={plotH}
                fill="transparent"
              >
                <title>{`${fullDate.format(dateOf(point.day))}: ${formatCount(point.value)}`}</title>
              </rect>
            </g>
          );
        })}
        {data.length > 0 ? (
          <>
            <text x={PAD.left} y={H - 6} className="fill-ink-muted text-[11px]">
              {shortDate.format(dateOf(data[0]!.day))}
            </text>
            <text
              x={W - PAD.right}
              y={H - 6}
              textAnchor="end"
              className="fill-ink-muted text-[11px]"
            >
              {shortDate.format(dateOf(data[data.length - 1]!.day))}
            </text>
          </>
        ) : null}
      </svg>
      <details>
        <summary className="inline-flex min-h-6 cursor-pointer items-center underline">
          {title}: table
        </summary>
        <table className="mt-2 text-sm">
          <thead>
            <tr>
              <th scope="col" className="pe-6 text-start">
                Day
              </th>
              <th scope="col" className="text-end">
                {title}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.day}>
                <th scope="row" className="pe-6 text-start font-normal">
                  {fullDate.format(dateOf(point.day))}
                </th>
                <td className="text-end tabular-nums">{formatCount(point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
