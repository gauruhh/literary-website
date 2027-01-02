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
  "options",
  "nextChapter",
  "loading",
  "failed",
  "retry",
] as const satisfies readonly (keyof ReaderLabels)[];

/**
 * The reader's labels as raw texts: the reader fills in {page}, {total} in the reader's digits.
 * A PDF work's reader is named as one (P7-5 Batch C); manga chapters keep "Manga reader".
 */
export async function readerLabelsFor(
  locale: "ne" | "en",
  kind: "manga" | "pdf" = "manga",
): Promise<ReaderLabels> {
  const r = await getTranslations({ locale, namespace: "MangaReader" });
  const labels = Object.fromEntries(
    READER_LABELS.map((key) => [key, r.raw(key) as string]),
  ) as ReaderLabels;
  return kind === "pdf" ? { ...labels, region: r.raw("regionPdf") as string } : labels;
}
