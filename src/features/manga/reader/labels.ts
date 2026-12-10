import "server-only";
import { getTranslations } from "next-intl/server";
import type { ReaderLabels } from "./MangaReader";

export const READER_LABELS = [
  "region",
  "previous",
  "next",
  "counter",
  "counterSpread",
  "goTo",
  "layout",
  "single",
  "spread",
  "vertical",
  "direction",
  "ltr",
  "rtl",
  "theme",
  "themeSystem",
  "themeLight",
  "themeDark",
  "zoomIn",
  "zoomOut",
  "zoomReset",
  "fullscreen",
  "exitFullscreen",
  "loading",
  "failed",
] as const satisfies readonly (keyof ReaderLabels)[];

/** The reader's labels as raw texts: the reader fills in {page}, {total} in the reader's digits. */
export async function readerLabelsFor(locale: "ne" | "en"): Promise<ReaderLabels> {
  const r = await getTranslations({ locale, namespace: "MangaReader" });
  return Object.fromEntries(
    READER_LABELS.map((key) => [key, r.raw(key) as string]),
  ) as ReaderLabels;
}
