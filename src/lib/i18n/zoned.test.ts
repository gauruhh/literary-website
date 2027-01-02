import { describe, expect, it } from "vitest";
import { dayStart, today } from "./zoned";

describe("days on a named clock", () => {
  it("finds midnight in summer and winter, and beside a change of the clock", () => {
    expect(dayStart("2027-01-05", "Australia/Sydney")).toBe("2027-01-04T13:00:00.000Z");
    expect(dayStart("2027-07-05", "Australia/Sydney")).toBe("2027-07-04T14:00:00.000Z");
    expect(dayStart("2027-10-03", "Australia/Sydney")).toBe("2027-10-02T14:00:00.000Z");
    expect(dayStart("2027-10-04", "Australia/Sydney")).toBe("2027-10-03T13:00:00.000Z");
    expect(dayStart("2027-01-05", "Asia/Kathmandu")).toBe("2027-01-04T18:15:00.000Z");
  });
  it("refuses what is not a day", () => {
    for (const day of ["", "2027-02-30x", "5 January", "2027-13-01"]) {
      expect(dayStart(day, "Australia/Sydney"), day).toBeNull();
    }
  });
  it("names the day it is there", () => {
    expect(today("Australia/Sydney", new Date("2027-01-04T12:59:00Z"))).toBe("2027-01-04");
    expect(today("Australia/Sydney", new Date("2027-01-04T13:00:00Z"))).toBe("2027-01-05");
  });
});
