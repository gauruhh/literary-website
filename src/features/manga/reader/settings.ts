/*
 * What the manga and PDF reader remembers on this device (P7-6 A, owner 2026-12-25).
 *
 * - The place: one entry per chapter (or PDF): page, finished, and a chosen reading direction.
 * - The settings: one entry per manga (or PDF), so a chosen layout and theme follow the reader to
 *   the next chapter. Only what the reader chose is kept, so a default may differ by device.
 *
 * Before P7-6 A the layout and theme were saved in the place entry on every visit, chosen or not.
 * There, anything but the default of that time ("single", "system") can only have been chosen: it
 * is still honoured, and moved to the settings.
 */

export type Mode = "single" | "spread" | "vertical";
export type Dir = "ltr" | "rtl";
export type ThemeChoice = "system" | "light" | "dark";

export type Place = { page?: number; done: boolean; dir?: Dir };
export type Settings = { mode?: Mode; theme?: ThemeChoice };

/**
 * Phones: narrow, or lying on their side (low, with a touch screen). Small tablets (744 px and
 * wider) are not phones. Decided when a chapter opens; turning the phone changes nothing.
 */
export const PHONE = "(max-width: 43.99rem), (max-height: 30rem) and (pointer: coarse)";

const isMode = (value: unknown): value is Mode =>
  value === "single" || value === "spread" || value === "vertical";
const isTheme = (value: unknown): value is ThemeChoice =>
  value === "system" || value === "light" || value === "dark";

function entry(key: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: reading still works.
  }
}

// The direction is remembered only when the reader chose it (`dirChoice`); otherwise the work's
// default applies, even if it changes later (M6-2). An older `dir` entry is ignored: it was saved
// on every visit, so it does not show a choice.
export function readPlace(placeKey: string): Place {
  const value = entry(placeKey);
  return {
    page: Number.isInteger(value.page) ? (value.page as number) : undefined,
    done: value.done === true,
    dir: value.dirChoice === "rtl" || value.dirChoice === "ltr" ? value.dirChoice : undefined,
  };
}

export function savePlace(placeKey: string, place: Place) {
  store(placeKey, {
    page: place.page,
    ...(place.dir ? { dirChoice: place.dir } : {}),
    ...(place.done ? { done: true } : {}),
  });
}

/** The reader's own choices: for this manga, else those saved with this chapter before P7-6 A. */
export function readSettings(settingsKey: string, placeKey: string): Settings {
  const shared = entry(settingsKey);
  const older = entry(placeKey);
  return {
    mode: isMode(shared.mode)
      ? shared.mode
      : isMode(older.mode) && older.mode !== "single"
        ? older.mode
        : undefined,
    theme: isTheme(shared.theme)
      ? shared.theme
      : isTheme(older.theme) && older.theme !== "system"
        ? older.theme
        : undefined,
  };
}

export function saveSettings(settingsKey: string, settings: Settings) {
  store(settingsKey, { ...readSettings(settingsKey, ""), ...settings });
}

/** The layout a chapter opens with: the reader's choice, else the device's default. */
export function openingMode(settings: Settings, phoneScroll: boolean): Mode {
  if (settings.mode) return settings.mode;
  return phoneScroll && window.matchMedia(PHONE).matches ? "vertical" : "single";
}

/**
 * The same decision before the first paint, as a tiny inline script beside the server's HTML: it
 * marks the document with the opening layout, and CSS (`data-reader-layout`, reading.css) shows the
 * server's one page as the scroll layout's first page. So nothing moves when the reader starts.
 */
export function layoutScript(settingsKey: string, placeKey: string, phoneScroll: boolean): string {
  const text = (value: string) => JSON.stringify(value).replace(/</g, "\\u003c");
  return (
    `(function(){var g=function(k){try{return(JSON.parse(localStorage.getItem(k)||"{}")||{}).mode}catch(e){}},` +
    `s=g(${text(settingsKey)}),o=g(${text(placeKey)});` +
    `if(!/^(single|spread|vertical)$/.test(s))s=/^(spread|vertical)$/.test(o)?o:` +
    `${phoneScroll ? `matchMedia(${text(PHONE)}).matches?"vertical":"single"` : `"single"`};` +
    `document.documentElement.dataset.readerLayout=s})()`
  );
}
