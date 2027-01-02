/**
 * Dates in the Author Studio: Nepal time, the author's own (as the analytics days already are).
 * The Studio's footer says so once, so single dates carry no time zone.
 */
const ZONE = "Asia/Kathmandu";

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: ZONE });
const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: ZONE,
});
const time = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: ZONE });
const longDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: ZONE,
});
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE });

type When = string | number;
export const studioDate = (when: When) => date.format(new Date(when));
export const studioDateTime = (when: When) => dateTime.format(new Date(when));
export const studioTime = (when: When) => time.format(new Date(when));
export const studioLongDay = (now: number) => longDay.format(now);

const DAY = 24 * 60 * 60 * 1000;

/** "today", "yesterday" or the date, by Nepal's calendar days. */
export function studioDay(iso: string, now: number): string {
  const day = isoDay.format(new Date(iso));
  if (day === isoDay.format(now)) return "today";
  if (day === isoDay.format(now - DAY)) return "yesterday";
  return studioDate(iso);
}
