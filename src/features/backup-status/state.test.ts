import { describe, expect, it } from "vitest";
import { backupWarnings, copyIsOver, type BackupState } from "./state";

const NOW = Date.parse("2027-06-01T00:00:00Z");
const before = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();
const days = (count: number) => before(count * 24);
const good: BackupState = {
  automatic: before(20),
  copies: [{ id: "a", made: days(30) }],
  jobs: before(1),
  deleting: false,
  list: null,
  copying: false,
  waiting: null,
};

describe("backup warnings", () => {
  it("are silent while everything is up to date", () => {
    expect(backupWarnings(good, NOW)).toEqual([]);
    expect(backupWarnings({ ...good, automatic: before(35) }, NOW)).toEqual([]);
  });

  it("say that the nightly backup is missing or late", () => {
    expect(backupWarnings({ ...good, automatic: null }, NOW)[0]).toMatch(/No automatic backup/);
    expect(backupWarnings({ ...good, automatic: before(37) }, NOW)).toHaveLength(1);
  });

  it("ask for a new own copy, and never to delete the newest one", () => {
    expect(backupWarnings({ ...good, copies: [] }, NOW)[0]).toMatch(/No backup copy of your own/);
    const only = { ...good, copies: [{ id: "a", made: days(200) }] };
    expect(backupWarnings(only, NOW)).toHaveLength(1);
    expect(backupWarnings(only, NOW)[0]).toMatch(/keep the old one/);
    expect(copyIsOver(only.copies, "a", NOW)).toBe(false);
  });

  it("ask to delete an old copy once a newer one was checked", () => {
    const copies = [
      { id: "new", made: days(3) },
      { id: "young", made: days(89) },
      { id: "old", made: days(91) },
    ];
    expect(copies.map(({ id }) => copyIsOver(copies, id, NOW))).toEqual([false, false, true]);
    expect(backupWarnings({ ...good, copies }, NOW)[0]).toMatch(/^One of your own copies is older/);
  });

  it("watch the copy outside the database only once it is set up", () => {
    const copying = { ...good, copying: true };
    expect(backupWarnings({ ...copying, list: before(25) }, NOW)).toEqual([]);
    expect(backupWarnings({ ...copying, list: before(27) }, NOW)[0]).toMatch(/list of deletions/);
    expect(backupWarnings(copying, NOW)).toHaveLength(1);
  });

  it("watch the notes and the list by the minute since migration 33", () => {
    const minutes = (count: number) => before(count / 60);
    const copying = { ...good, copying: true, list: days(2), checked: minutes(59) };
    expect(backupWarnings({ ...copying, waiting: minutes(14) }, NOW)).toEqual([]);
    expect(backupWarnings({ ...copying, waiting: minutes(16) }, NOW)).toEqual([
      expect.stringMatching(/still not recorded outside/),
    ]);
    for (const checked of [minutes(61), null]) {
      expect(backupWarnings({ ...copying, checked }, NOW)).toEqual([
        expect.stringMatching(/not been up to date for more than an hour/),
      ]);
    }
    expect(backupWarnings({ ...good, waiting: days(2), checked: null }, NOW)).toEqual([]);
  });

  it("say that the regular job stands still", () => {
    expect(backupWarnings({ ...good, jobs: null }, NOW)[0]).toMatch(/has not run yet/);
    expect(backupWarnings({ ...good, jobs: before(25) }, NOW)).toHaveLength(1);
  });
});
