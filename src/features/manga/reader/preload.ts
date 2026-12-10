/*
 * Which pages the paged reader fetches ahead (Phase 4 R4: the next three pages, plus the
 * previous view so turning back is instant), and which image variant to fetch for them.
 */

export const PRELOAD_AHEAD = 3;

/** Indices to load around the view that starts at `first` and shows `step` pages. */
export function preloadIndices(first: number, step: number, count: number): number[] {
  const from = Math.max(0, first - step);
  const to = Math.min(count, first + step + PRELOAD_AHEAD);
  const indices: number[] = [];
  for (let i = from; i < to; i += 1) indices.push(i);
  return indices;
}

/** The smallest variant at least `targetPx` wide (else the largest): what srcset would pick. */
export function pickVariant<T extends { w: number }>(variants: readonly T[], targetPx: number): T {
  const sorted = [...variants].sort((a, b) => a.w - b.w);
  return sorted.find((variant) => variant.w >= targetPx) ?? sorted[sorted.length - 1]!;
}
