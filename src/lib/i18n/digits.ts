/**
 * Locale digits that are identical on the server and in every browser.
 *
 * Node's ICU formats `ne` numbers with Devanagari digits (१२), while Chromium's bundled ICU
 * uses Latin digits (12). In Client Components that difference causes a hydration mismatch,
 * so React re-renders the whole document and drops attributes set before hydration (the theme).
 * Client Components must therefore use this helper instead of `useFormatter().number`.
 */
const DEVANAGARI_DIGITS = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"] as const;

export function toLocaleDigits(value: number | string, locale: string): string {
  const text = String(value);
  if (!locale.startsWith("ne")) return text;
  return text.replace(/[0-9]/g, (d) => DEVANAGARI_DIGITS[Number(d)]!);
}
