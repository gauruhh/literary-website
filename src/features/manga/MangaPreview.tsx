import Link from "next/link";
import { ActionButton } from "@/features/publishing/forms";
import { publishChapter } from "@/features/publishing/actions";
import { isPdfPage } from "@/lib/manga/model";
import { mangaFontVariables } from "@/styles/manga-fonts";
import { MangaReader, type ReaderLabels } from "./reader/MangaReader";
import { getMangaDraft } from "./queries";

/** English reader texts for the admin preview (the public page uses messages/*.json). */
export const ADMIN_READER_LABELS: ReaderLabels = {
  region: "Manga reader (preview)",
  previous: "Previous page",
  next: "Next page",
  counter: "Page {page} of {total}",
  counterSpread: "Pages {first}–{last} of {total}",
  goTo: "Page",
  layout: "Layout",
  single: "One page",
  spread: "Two pages",
  vertical: "Scroll",
  direction: "Reading direction",
  ltr: "Left to right",
  rtl: "Right to left",
  theme: "Theme",
  themeSystem: "As the device",
  themeLight: "Light",
  themeDark: "Dark",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  zoomReset: "Actual size",
  fullscreen: "Full screen",
  exitFullscreen: "Exit full screen",
  options: "Reading options",
  nextChapter: "Next chapter",
  loading: "Loading the page…",
  failed: "This page could not be shown.",
  retry: "Try again",
};

/**
 * The draft of a manga chapter in the real reader, before publication. The reader fetches the
 * draft's page files from /media/<id>, which the aal2 administrator may read; visitors get them
 * only after publication.
 */
export async function MangaPreview({
  workId,
  sectionId,
  workTitle,
  title,
  warning,
  readingDirection = "ltr",
}: {
  workId: string;
  sectionId: string;
  workTitle: string;
  title: string;
  warning?: string;
  readingDirection?: "ltr" | "rtl";
}) {
  const draft = await getMangaDraft(sectionId);
  const back = `/admin/works/${workId}/chapters/${sectionId}`;
  if (!draft?.doc || draft.doc.pages.length === 0) {
    return (
      <p className="text-sm">
        There are no imported pages to preview.{" "}
        <Link href={back} className="underline underline-offset-4">
          Import pages
        </Link>
      </p>
    );
  }
  const doc = draft.doc;
  const warnings = doc.import?.warnings.length ?? 0;
  const ready = draft.confirmed && (warnings === 0 || draft.acknowledged);
  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href={back} className="underline underline-offset-4">
          Back to the chapter
        </Link>
      </p>
      <section
        aria-labelledby="preview-heading"
        className="space-y-3 rounded border-2 border-sepia-text p-4"
      >
        <h1 id="preview-heading" className="font-semibold">
          Preview of the draft (not public): {workTitle} · {title}
        </h1>
        <p className="text-sm" data-testid="preview-version" data-version={draft.version}>
          Draft version {draft.version}, {doc.pages.length} page{doc.pages.length === 1 ? "" : "s"}.
          Publishing makes exactly these pages public; a later import stays in the draft until you
          publish again.
        </p>
        {warning ? <p className="text-sm font-medium">{warning}</p> : null}
        {ready ? (
          <ActionButton
            action={publishChapter}
            fields={{ workId, sectionId, version: draft.version }}
            label="Publish this version"
            variant="primary"
          />
        ) : (
          <p className="text-sm font-medium" data-testid="publish-blocked">
            Confirm the imported appearance on the{" "}
            <Link href={back} className="underline underline-offset-4">
              chapter page
            </Link>{" "}
            before publishing.
          </p>
        )}
      </section>
      <MangaReader
        pages={doc.pages}
        styleId={doc.style ?? null}
        storageKey={`manga-preview:${workId}:${sectionId}`}
        settingsKey={`manga-preview-settings:${workId}`}
        phoneScroll={!doc.pages.some(isPdfPage)}
        defaultDir={readingDirection}
        fontClass={mangaFontVariables}
        labels={ADMIN_READER_LABELS}
        locale="en"
        scope="preview"
      />
    </div>
  );
}
