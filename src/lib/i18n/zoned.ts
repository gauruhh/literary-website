/** The moment a calendar day begins on a named clock ("2027-01-05" in Sydney), as ISO. */
export function dayStart(day: string, timeZone: string): string | null {
  const utc = Date.parse(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(utc)) return null;
  const clock = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  // Offsets are whole quarter hours: look for the one whose clock shows midnight of that day.
  for (let quarter = -56; quarter <= 56; quarter++) {
    const at = new Date(utc - quarter * 900_000);
    if (clock.format(at).replace(/\D+/g, "-") === `${day}-00-00`) return at.toISOString();
  }
  return null;
}

/** The calendar day it is now on a named clock. */
export const today = (timeZone: string, now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
