import { getTranslations } from "next-intl/server";
import type { LiteraryDoc } from "@/lib/content/doc/model";
import { LiteraryText, type FigureSources } from "@/lib/content/doc/render";

/** Language attribute for a text: mixed-language works leave it to the page. */
export const textLang = (lang: string) => (lang === "ne" || lang === "en" ? lang : undefined);

/**
 * The allow-listed renderer with the interface's labels for notes. Server-only (labels are
 * functions), shared by the public pages and the admin preview.
 */
export async function WorkText({
  doc,
  lang,
  idPrefix,
  locale,
  sidenotes,
  figures,
}: {
  doc: LiteraryDoc;
  lang: string;
  idPrefix?: string;
  /** Interface language of the labels (the public locale, or "en" in the admin area). */
  locale: "ne" | "en";
  /** Margin notes on wide screens (essays, Phase 4 R3). */
  sidenotes?: boolean;
  /** FR-07: served copies of the figures' images (none: captions only). */
  figures?: FigureSources;
}) {
  const t = await getTranslations({ locale, namespace: "Reading" });
  return (
    <LiteraryText
      doc={doc}
      lang={textLang(lang)}
      idPrefix={idPrefix}
      sidenotes={sidenotes}
      figures={figures}
      labels={{
        notes: t("notes"),
        noteReference: (number) => t("noteReference", { number }),
        backToText: (number) => t("backToText", { number }),
      }}
    />
  );
}
