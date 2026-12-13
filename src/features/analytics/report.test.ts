import { describe, expect, it } from "vitest";
import {
  addDays,
  change,
  formatChange,
  kathmanduStart,
  niceMax,
  parsePeriod,
  parseSort,
  periodRanges,
  readThrough,
  toCsv,
} from "./report";

describe("dashboard periods", () => {
  it("accepts only the offered periods, defaulting to 30 days", () => {
    expect(parsePeriod("7")).toBe(7);
    expect(parsePeriod(["365"])).toBe(365);
    expect(parsePeriod("8")).toBe(30);
    expect(parsePeriod(undefined)).toBe(30);
    expect(parsePeriod("30; drop table")).toBe(30);
    expect(parseSort("rate")).toBe("rate");
    expect(parseSort("title")).toBe("views");
  });

  it("does calendar arithmetic on dates, across months, years and leap days", () => {
    expect(addDays("2026-12-13", -12)).toBe("2026-12-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("compares a period with the equal period before it", () => {
    expect(periodRanges("2026-12-13", 7)).toEqual({
      current: { from: "2026-12-07", to: "2026-12-13" },
      previous: { from: "2026-11-30", to: "2026-12-06" },
    });
    const year = periodRanges("2026-12-13", 365);
    expect(year.current.from).toBe("2025-12-14");
    expect(year.previous).toEqual({ from: "2024-12-14", to: "2025-12-13" });
  });

  it("starts Kathmandu days at local midnight (UTC+05:45, D5)", () => {
    expect(new Date(kathmanduStart("2026-12-13")).toISOString()).toBe("2026-12-12T18:15:00.000Z");
  });
});

describe("figures", () => {
  it("reports changes only when there is something to compare with", () => {
    expect(change(150, 100)).toBe(0.5);
    expect(change(5, 0)).toBeNull();
    expect(formatChange(null)).toBe("no earlier data");
    expect(formatChange(-0.25)).toBe("-25% on the previous period");
  });

  it("shows read-through only from the minimum number of views, never above 100%", () => {
    expect(readThrough(5, 19, 20)).toBeNull();
    expect(readThrough(5, 20, 20)).toBe(0.25);
    expect(readThrough(3, 2)).toBe(1);
    expect(readThrough(0, 0)).toBeNull();
  });

  it("rounds axis maxima to 1, 2 or 5 times a power of ten", () => {
    expect([0, 1, 3, 7, 12, 99, 101, 2500].map(niceMax)).toEqual([1, 1, 5, 10, 20, 100, 200, 5000]);
  });
});

describe("CSV export", () => {
  it("quotes, escapes and neutralises spreadsheet formulas", () => {
    expect(
      toCsv([
        ["section", "title", "views"],
        ["work", 'A "quoted", title', 3],
        ["work", '=HYPERLINK("x")', null],
        ["work", "-1+2", 0],
        ["work", "नेपाली शीर्षक", 1],
      ]),
    ).toBe(
      'section,title,views\r\nwork,"A ""quoted"", title",3\r\nwork,"\'=HYPERLINK(""x"")",\r\nwork,\'-1+2,0\r\nwork,नेपाली शीर्षक,1\r\n',
    );
  });
});
