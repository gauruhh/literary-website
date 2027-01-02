import { describe, expect, it } from "vitest";
import { momentIn } from "./moment";

describe("a moment on the author's clock", () => {
  it("is written out in both languages", () => {
    // 9 am in Sydney's summer is 22:00 UTC the day before.
    expect(momentIn("2027-01-03T22:00:00Z", "Australia/Sydney", "en")).toEqual({
      longDate: "4 January 2027",
      date: "4 Jan 2027",
      day: "4 January",
      time: "9 am",
    });
    expect(momentIn("2027-01-03T22:00:00Z", "Australia/Sydney", "ne")).toEqual({
      longDate: "४ जनवरी २०२७",
      date: "४ जनवरी २०२७",
      day: "४ जनवरी",
      time: "९:००",
    });
  });
  it("follows the change of the clock, and keeps the minutes", () => {
    expect(momentIn("2027-07-03T22:30:00Z", "Australia/Sydney", "en").time).toBe("8:30 am");
    expect(momentIn("2027-07-03T14:00:00Z", "Australia/Sydney", "en").time).toBe("12 am");
    expect(momentIn("2027-07-03T02:05:00Z", "Australia/Sydney", "en").time).toBe("12:05 pm");
  });
});
