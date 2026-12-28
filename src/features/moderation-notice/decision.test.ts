import { expect, it } from "vitest";
import { daysOf, holds, type AccountDecision } from "./decision";

const pause: AccountDecision = {
  kind: "commentsPaused",
  reason: "Placeholder reason.",
  decidedAt: "2026-12-27T22:00:00Z",
  until: "2027-01-03T22:00:00Z",
};

it("ends at its own moment", () => {
  expect(holds(pause, new Date("2027-01-03T21:59:59Z"))).toBe(true);
  expect(holds(pause, new Date("2027-01-03T22:00:00Z"))).toBe(false);
});
it("without an end never ends by itself", () => {
  const forever = { ...pause };
  delete forever.until;
  expect(holds(forever, new Date("2099-01-01T00:00:00Z"))).toBe(true);
  expect(daysOf(forever)).toBeNull();
});
it("counts whole days, also over a change of the clock", () => {
  expect(daysOf(pause)).toBe(7);
  // Sydney's clock goes back on 4 April 2027: 30 days there are one hour longer.
  expect(
    daysOf({ ...pause, decidedAt: "2027-03-14T22:00:00Z", until: "2027-04-13T23:00:00Z" }),
  ).toBe(30);
});
