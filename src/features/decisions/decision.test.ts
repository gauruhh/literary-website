import { expect, it } from "vitest";
import { holds, isLevel, type Decision } from "./decision";

const pause: Decision = {
  id: "a6000000-0000-4000-8000-0000000000d1",
  level: 3,
  reason: "Placeholder reason.",
  madeAt: "2026-12-27T22:00:00Z",
  endsAt: "2027-01-03T22:00:00Z",
  overAt: null,
  overHow: null,
};

it("ends at its own moment", () => {
  expect(holds(pause, new Date("2027-01-03T21:59:59Z"))).toBe(true);
  expect(holds(pause, new Date("2027-01-03T22:00:00Z"))).toBe(false);
});
it("without an end never ends by itself, only by the author", () => {
  const forever = { ...pause, level: 5 as const, endsAt: null };
  expect(holds(forever, new Date("2099-01-01T00:00:00Z"))).toBe(true);
  expect(holds({ ...forever, overAt: "2027-01-01T00:00:00Z" }, new Date("2099-01-01"))).toBe(false);
});
it("a warning restricts nothing", () => {
  expect(holds({ ...pause, level: 1, endsAt: null }, new Date("2026-12-28"))).toBe(false);
});
it("knows the five levels", () => {
  expect([0, 1, 5, 6, "3", null].map(isLevel)).toEqual([false, true, true, false, false, false]);
});
