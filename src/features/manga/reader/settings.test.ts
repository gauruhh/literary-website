import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  layoutScript,
  openingMode,
  readPlace,
  readSettings,
  savePlace,
  saveSettings,
} from "./settings";

const SETTINGS = "manga-settings:work";
const CHAPTER = "manga:work:one";
const stored = new Map<string, string>();
const localStorage = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
};
const dataset: Record<string, string> = {};
const phone = (is: boolean) => {
  const matchMedia = vi.fn(() => ({ matches: is }));
  vi.stubGlobal("matchMedia", matchMedia);
  vi.stubGlobal("window", { matchMedia });
};
const put = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

beforeEach(() => {
  stored.clear();
  delete dataset.readerLayout;
  vi.stubGlobal("localStorage", localStorage);
  vi.stubGlobal("document", { documentElement: { dataset } });
  phone(false);
});

afterAll(() => vi.unstubAllGlobals());

describe("the reader's place", () => {
  it("keeps the page, a chosen direction and whether the chapter is finished", () => {
    savePlace(CHAPTER, { page: 4, done: true, dir: "rtl" });
    expect(readPlace(CHAPTER)).toEqual({ page: 4, done: true, dir: "rtl" });
    savePlace(CHAPTER, { page: 2, done: false });
    expect(readPlace(CHAPTER)).toEqual({ page: 2, done: false, dir: undefined });
  });

  it("ignores broken or foreign values", () => {
    localStorage.setItem(CHAPTER, "{not json");
    expect(readPlace(CHAPTER)).toEqual({ page: undefined, done: false, dir: undefined });
    put(CHAPTER, { page: "4", done: "yes", dir: "rtl" });
    expect(readPlace(CHAPTER)).toEqual({ page: undefined, done: false, dir: undefined });
    put(CHAPTER, null);
    expect(readPlace(CHAPTER).page).toBeUndefined();
  });
});

describe("the reader's settings", () => {
  it("shares a chosen layout and theme between chapters, each on its own", () => {
    saveSettings(SETTINGS, { mode: "spread" });
    saveSettings(SETTINGS, { theme: "dark" });
    expect(readSettings(SETTINGS, "manga:work:two")).toEqual({ mode: "spread", theme: "dark" });
  });

  it("honours choices saved with a chapter before P7-6 A, not the defaults saved unasked", () => {
    put(CHAPTER, { mode: "vertical", theme: "light", page: 3 });
    expect(readSettings(SETTINGS, CHAPTER)).toEqual({ mode: "vertical", theme: "light" });
    put(CHAPTER, { mode: "single", theme: "system", page: 3 });
    expect(readSettings(SETTINGS, CHAPTER)).toEqual({ mode: undefined, theme: undefined });
  });

  it("puts a newer choice for the manga before an older one of a chapter", () => {
    put(CHAPTER, { mode: "vertical", theme: "dark" });
    saveSettings(SETTINGS, { mode: "single", theme: "system" });
    expect(readSettings(SETTINGS, CHAPTER)).toEqual({ mode: "single", theme: "system" });
  });
});

describe("the opening layout, before and after the reader starts", () => {
  const cases = [
    { name: "nothing chosen", shared: null, older: null },
    { name: "one page chosen", shared: { mode: "single" }, older: null },
    { name: "two pages chosen", shared: { mode: "spread" }, older: { mode: "vertical" } },
    { name: "scroll chosen", shared: { mode: "vertical" }, older: null },
    { name: "an older scroll choice", shared: null, older: { mode: "vertical" } },
    { name: "an older default", shared: null, older: { mode: "single" } },
    { name: "a foreign value", shared: { mode: "</script>" }, older: 7 },
  ];
  for (const isPhone of [true, false]) {
    for (const phoneScroll of [true, false]) {
      for (const { name, shared, older } of cases) {
        it(`${name}, ${isPhone ? "phone" : "computer"}, ${phoneScroll ? "manga" : "PDF"}`, () => {
          phone(isPhone);
          if (shared) put(SETTINGS, shared);
          if (older) put(CHAPTER, older);
          const mode = openingMode(readSettings(SETTINGS, CHAPTER), phoneScroll);
          new Function(layoutScript(SETTINGS, CHAPTER, phoneScroll))();
          expect(dataset.readerLayout).toBe(mode);
          if (!shared && !older) expect(mode).toBe(isPhone && phoneScroll ? "vertical" : "single");
        });
      }
    }
  }

  it("cannot close its script element", () => {
    expect(layoutScript("</script><b>", "x", true)).not.toContain("</script>");
  });
});
