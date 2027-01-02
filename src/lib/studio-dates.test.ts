import { describe, expect, it } from "vitest";
import { studioDateTime, studioDay, studioLongDay } from "./studio-dates";

// 18:30 UTC is 00:15 the next day in Nepal (UTC+05:45).
const now = Date.parse("2026-12-14T18:30:00Z");

describe("studio dates (Nepal time)", () => {
  it("names today and yesterday by Nepal's calendar", () => {
    // The comma depends on the ICU version; only the server formats these.
    expect(studioLongDay(now)).toMatch(/^Tuesday,? 15 December 2026$/);
    expect(studioDay("2026-12-14T18:20:00Z", now)).toBe("today");
    expect(studioDay("2026-12-14T18:10:00Z", now)).toBe("yesterday");
    expect(studioDay("2026-12-13T18:10:00Z", now)).toBe("13 Dec 2026");
  });
  it("shows the time in Nepal", () => {
    expect(studioDateTime("2026-12-14T18:30:00Z")).toBe("15 Dec 2026, 00:15");
  });
});
