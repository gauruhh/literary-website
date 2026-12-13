/**
 * Phase 6 dashboard: pure helpers (periods, comparisons, rates, CSV, chart scales). No data
 * access here; see dashboard.ts.
 */

export const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "12 months" },
] as const;
export type PeriodDays = (typeof PERIODS)[number]["days"];

export function parsePeriod(value: unknown): PeriodDays {
  const days = Number(Array.isArray(value) ? value[0] : value);
  return PERIODS.some((period) => period.days === days) ? (days as PeriodDays) : 30;
}

export const SORTS = ["views", "reads", "rate"] as const;
export type WorkSort = (typeof SORTS)[number];
export function parseSort(value: unknown): WorkSort {
  const sort = Array.isArray(value) ? value[0] : value;
  return (SORTS as readonly unknown[]).includes(sort) ? (sort as WorkSort) : "views";
}

/** Calendar arithmetic on ISO dates (YYYY-MM-DD), independent of the server's time zone. */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export type Range = { from: string; to: string };

/** The period ending today (Kathmandu, from the database) and the equal period before it. */
export function periodRanges(today: string, days: number): { current: Range; previous: Range } {
  const from = addDays(today, 1 - days);
  return {
    current: { from, to: today },
    previous: { from: addDays(from, -days), to: addDays(from, -1) },
  };
}

/** Start of a Kathmandu calendar day as an absolute instant (for timestamp filters). */
export function kathmanduStart(isoDate: string): string {
  return `${isoDate}T00:00:00+05:45`;
}

/** Relative change, or null when there is nothing to compare with. */
export function change(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return (current - previous) / previous;
}

/** Below this many views a work's estimated read-through is not shown (too noisy). */
export const MIN_RATE_VIEWS = 20;

export function readThrough(reads: number, views: number, minViews = 1): number | null {
  return views >= minViews && views > 0 ? Math.min(reads / views, 1) : null;
}

/** Page kinds whose views are views of a text (the denominator of read-through). */
export const READING_KINDS = ["work", "chapter", "reading"] as const;

const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });
const signedPercent = new Intl.NumberFormat("en-GB", {
  style: "percent",
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
});
const whole = new Intl.NumberFormat("en-GB");

export const formatCount = (value: number) => whole.format(value);
export const formatRate = (value: number | null) => (value === null ? "–" : percent.format(value));
export const formatChange = (value: number | null) =>
  value === null ? "no earlier data" : `${signedPercent.format(value)} on the previous period`;

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${whole.format(Math.ceil(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * CSV (RFC 4180) of aggregates. Cells that a spreadsheet would run as a formula (=, +, -, @,
 * tab, carriage return at the start) are prefixed with an apostrophe.
 */
export type CsvCell = string | number | null;
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  const cell = (value: CsvCell) => {
    if (value === null) return "";
    if (typeof value === "number") return String(value);
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** A round axis maximum (1, 2 or 5 × a power of ten) at or above `value`. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 5, 10]) if (step * power >= value) return step * power;
  return 10 * power;
}
