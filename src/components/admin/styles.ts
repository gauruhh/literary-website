/**
 * Admin control styles (design tokens only). A plain module, so both Server Components and
 * client forms can use the strings (a "use client" module would hand server code a reference).
 */
const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text";

export const adminStyles = {
  primary: `inline-flex min-h-10 items-center justify-center rounded bg-ink px-4 text-sm font-medium text-paper hover:opacity-90 disabled:opacity-60 ${focus}`,
  secondary: `inline-flex min-h-10 items-center justify-center rounded border border-ink px-4 text-sm font-medium hover:bg-surface disabled:opacity-60 ${focus}`,
  danger: `inline-flex min-h-10 items-center justify-center rounded border border-danger px-4 text-sm font-medium text-danger hover:bg-surface disabled:opacity-60 ${focus}`,
  small: `inline-flex min-h-8 min-w-8 items-center justify-center rounded border border-parchment px-2 text-sm hover:bg-surface disabled:opacity-40 ${focus}`,
  /** Ordering arrows: a fixed 44 × 44 px touch target, the same on every row. */
  reorder: `inline-flex size-11 shrink-0 items-center justify-center rounded border border-parchment text-base hover:bg-surface aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent ${focus}`,
  /** The action beside the arrows (Trash, Remove): the same height, never stretched. */
  rowAction: `inline-flex min-h-11 shrink-0 items-center justify-center rounded border border-parchment px-3 text-sm hover:bg-surface aria-disabled:cursor-not-allowed aria-disabled:opacity-40 ${focus}`,
  field: `mt-1 block w-full rounded border border-parchment bg-paper px-3 py-2 text-ink ${focus}`,
  link: `inline-flex min-h-6 items-center underline underline-offset-4 ${focus}`,
} as const;
