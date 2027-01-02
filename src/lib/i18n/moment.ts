import { shortDate } from "./dates";
import { toLocaleDigits } from "./digits";

const EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/**
 * One moment on a named clock, in the words of the page: "28 December 2026", "4 Jan 2027",
 * "4 January" and "9 am" (Nepali: "९:००"). Written out here for the reason given in dates.ts.
 */
export function momentIn(iso: string, timeZone: string, locale: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  ) as Record<"year" | "month" | "day" | "hour" | "minute", string>;
  const date = shortDate(`${parts.year}-${parts.month}-${parts.day}`, locale);
  const hour = Number(parts.hour);
  if (locale !== "en") {
    return {
      longDate: date,
      date,
      day: date.replace(/ [^ ]+$/, ""),
      time: toLocaleDigits(`${hour}:${parts.minute}`, locale),
    };
  }
  const day = `${Number(parts.day)} ${EN[Number(parts.month) - 1]}`;
  const minutes = parts.minute === "00" ? "" : `:${parts.minute}`;
  return {
    longDate: `${day} ${parts.year}`,
    date,
    day,
    time: `${hour % 12 || 12}${minutes} ${hour < 12 ? "am" : "pm"}`,
  };
}
