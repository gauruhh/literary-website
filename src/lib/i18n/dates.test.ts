import { describe, expect, it } from "vitest";
import { shortDate } from "./dates";

describe("shortDate (P7-4 card dates)", () => {
  it("puts the day first in both languages", () => {
    expect(shortDate("2026-12-16", "en")).toBe("16 Dec 2026");
    expect(shortDate("2026-12-16", "ne")).toBe("१६ डिसेम्बर २०२६");
  });
  it("drops leading zeros and ignores a time part", () => {
    expect(shortDate("2026-01-05T23:59:00Z", "en")).toBe("5 Jan 2026");
    expect(shortDate("2026-01-05", "ne")).toBe("५ जनवरी २०२६");
  });
  it("returns nothing for an invalid date, never a stray separator", () => {
    expect(shortDate("", "en")).toBe("");
    expect(shortDate("2026-13-01", "en")).toBe("");
    expect(shortDate("not a date", "ne")).toBe("");
  });
});
