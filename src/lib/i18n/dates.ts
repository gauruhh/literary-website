import { toLocaleDigits } from "./digits";

/*
 * The short publication date on cards (Phase 7 P7-4): day, month and year, in that order in
 * both languages, as in the approved specimens ("16 Dec 2026", "१६ डिसेम्बर २०२६"). Written
 * out here instead of through ICU, so Nepali never comes out year first and the server and
 * every browser agree (the same reason as toLocaleDigits).
 */
const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  ne: [
    "जनवरी",
    "फेब्रुअरी",
    "मार्च",
    "अप्रिल",
    "मे",
    "जुन",
    "जुलाई",
    "अगस्ट",
    "सेप्टेम्बर",
    "अक्टोबर",
    "नोभेम्बर",
    "डिसेम्बर",
  ],
} as const;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** An ISO date (YYYY-MM-DD, a time part is ignored) as a short card date; "" if invalid. */
export function shortDate(iso: string, locale: string): string {
  const match = ISO_DATE.exec(iso);
  if (!match) return "";
  const [, year, month, day] = match;
  const name = MONTHS[locale === "en" ? "en" : "ne"][Number(month) - 1];
  if (!name || Number(day) < 1 || Number(day) > 31) return "";
  return toLocaleDigits(`${Number(day)} ${name} ${year}`, locale);
}
