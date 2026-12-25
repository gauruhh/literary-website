import { mangaFontVariables } from "@/styles/manga-fonts";
import { ConfirmImportForm } from "./forms";
import { MangaImporter, ReportList } from "./MangaImporter";
import { MangaPage } from "./MangaPage";
import { PageFrame } from "./PageFrame";
import { ReorderList } from "@/features/publishing/ReorderList";
import { moveMangaPage } from "@/features/structure/actions";
import { getMangaDraft, listMangaRevisions, loadMangaPage } from "./queries";
import { MangaHistory } from "./MangaHistory";
import { removeMangaPage } from "./page-actions";
import { PageSources } from "./PageSources";
import { MediaUploader } from "@/features/media/MediaUploader";
import { listMedia } from "@/features/media/queries";
import { isImagePage, isPdfPage, type MangaPageEntry } from "@/lib/manga/model";

function pageKind(page: MangaPageEntry): string {
  if (isImagePage(page)) return "image";
  if (isPdfPage(page)) return `PDF page ${page.n}`;
  return "drawing";
}

const RULES: Record<string, string> = {
  "data-page": "elements marked data-page",
  containers: "containers that each hold one drawing",
  svg: "each top-level SVG drawing",
  "standalone-svg": "the whole SVG file",
};

/** A manga or illustrated chapter: import, report, side-by-side review and confirmation. */
export async function MangaChapter({
  workId,
  sectionId,
  page,
}: {
  workId: string;
  sectionId: string;
  page: number;
}) {
  const draft = await getMangaDraft(sectionId);
  if (!draft || !draft.docValid || !draft.doc) {
    return (
      <p role="alert" className="rounded border border-danger p-3 text-danger">
        The stored chapter did not pass validation, so it was not opened and nothing has been
        changed. Report this before importing again.
      </p>
    );
  }
  const doc = draft.doc;
  const count = doc.pages.length;
  const index = Math.min(Math.max(page, 1), Math.max(count, 1)) - 1;
  const loaded = count > 0 ? await loadMangaPage(doc, index) : null;
  const href = (n: number) => `/admin/works/${workId}/chapters/${sectionId}?page=${n}`;
  const revisions = await listMangaRevisions(sectionId);
  const used = new Set(doc.media);
  const ownMedia = (await listMedia()).filter((item) => item.workId === workId);
  const inChapter = (item: (typeof ownMedia)[number]) =>
    item.derived.some((derived) => used.has(derived.id));
  const images = ownMedia
    .filter((item) => item.kind === "image")
    .map((item) => ({
      id: item.id,
      filename: item.filename || item.id,
      inChapter: inChapter(item),
    }));
  const pdfs = ownMedia
    .filter((item) => item.kind === "pdf")
    .map((item) => ({
      id: item.id,
      filename: item.filename || item.id,
      pages: item.pages ?? 0,
      inChapter: inChapter(item),
    }));

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="import-pages"
        className="space-y-3 rounded border border-parchment p-4"
      >
        <h2 id="import-pages" className="font-semibold">
          {count > 0 ? "Replace the pages" : "Import pages"}
        </h2>
        <MangaImporter
          mode="import"
          fontClass={mangaFontVariables}
          workId={workId}
          sectionId={sectionId}
          version={draft.version}
          hasPages={count > 0}
        />
      </section>

      <section
        aria-labelledby="add-pages"
        className="space-y-4 rounded border border-parchment p-4"
        data-testid="add-pages"
      >
        <h2 id="add-pages" className="font-semibold">
          Add image or PDF pages
        </h2>
        <p className="text-sm">
          Upload images (several at once) or a PDF to this work, then choose which become pages.
          Readers only ever receive the prepared copies, never the originals.
        </p>
        <MediaUploader works={[{ id: workId, label: "This work" }]} defaultWork={workId} />
        <PageSources
          workId={workId}
          sectionId={sectionId}
          version={draft.version}
          images={images}
          pdfs={pdfs}
        />
      </section>

      {count > 0 && !doc.import ? (
        <section
          aria-labelledby="pages-confirm"
          className="space-y-2 rounded border border-parchment p-4"
          data-testid="import-confirmation"
          data-confirmed={draft.confirmed ? "yes" : "no"}
        >
          <h2 id="pages-confirm" className="font-semibold">
            Pages ({count})
          </h2>
          {draft.confirmed ? (
            <p className="text-sm font-medium">Appearance confirmed.</p>
          ) : (
            <>
              <p className="text-sm">
                Check the pages in the preview (Preview and publish), then confirm. A chapter can be
                published only after this confirmation; any later change withdraws it.
              </p>
              <ConfirmImportForm sectionId={sectionId} version={draft.version} warnings={0} />
            </>
          )}
        </section>
      ) : null}

      {count > 0 && doc.import ? (
        <section
          aria-labelledby="imported"
          className="space-y-4 rounded border border-parchment p-4"
          data-testid="imported"
        >
          <h2 id="imported" className="font-semibold">
            Imported pages ({count})
          </h2>
          <p className="text-sm">
            From <code>{doc.import.filename}</code> ({doc.import.format.toUpperCase()}), pages found
            by {RULES[doc.import.rule]}. SHA-256 of the original{" "}
            <code title={doc.import.sha256}>{doc.import.sha256.slice(0, 12)}…</code>
          </p>
          <ReportList items={doc.import.report} />
          <div
            className="space-y-2"
            data-testid="import-confirmation"
            data-confirmed={draft.confirmed ? "yes" : "no"}
          >
            {draft.confirmed ? (
              <p className="text-sm font-medium">
                Appearance confirmed{draft.acknowledged ? " (warnings acknowledged)" : ""}.
              </p>
            ) : (
              <>
                <p className="text-sm">
                  Compare each imported page with the original, then confirm. A manga chapter can be
                  published only after this confirmation; any later change withdraws it.
                </p>
                <ConfirmImportForm
                  sectionId={sectionId}
                  version={draft.version}
                  warnings={doc.import.warnings.length}
                />
              </>
            )}
          </div>
        </section>
      ) : null}

      {count > 0 ? (
        <section
          aria-labelledby="page-order"
          className="space-y-2 rounded border border-parchment p-4"
          data-testid="page-order"
        >
          <h2 id="page-order" className="font-semibold">
            Page order
          </h2>
          <p className="text-sm text-ink-muted">
            Move pages with ↑ and ↓. Each move is saved at once and recorded.
          </p>
          <ReorderList
            items={doc.pages.map((entry, i) => ({
              id: entry.id,
              title: `Page ${i + 1}`,
              href: `/admin/works/${workId}/chapters/${sectionId}?page=${i + 1}`,
              details: (
                <>
                  {pageKind(entry)} · <code>{entry.id}</code>
                </>
              ),
            }))}
            move={moveMangaPage}
            rowAction={{
              action: removeMangaPage,
              label: "Remove",
              ariaLabel: "Remove “{title}”",
              confirm: {
                text: "Remove this page from the chapter? Its file stays in the media library.",
                label: "Remove the page",
              },
            }}
            fields={{ workId, sectionId, version: String(draft.version) }}
            itemField="pageId"
            label="Pages, in reading order"
            emptyText="No pages."
            listTestId="page-list"
            rowTestId="page-row"
            messageTestId="page-reorder-message"
          />
        </section>
      ) : null}

      {count > 0 && doc.import ? (
        // Wider than the admin column, so neither preview is shrunk; stacked below 80rem.
        <section
          aria-label="Compare with the original"
          className="ml-[calc((100%_-_min(100vw_-_3rem,100rem))/2)] w-[min(100vw_-_3rem,100rem)]"
          data-testid="compare"
        >
          <PageFrame
            index={index}
            count={count}
            previous={{ href: href(index) }}
            next={{ href: href(index + 2) }}
          >
            <div className="grid items-start gap-4 xl:grid-cols-2">
              <figure className="space-y-1 xl:sticky xl:top-4">
                <figcaption className="text-sm font-medium">
                  Original file (isolated, its own scripts; scroll inside it)
                </figcaption>
                <iframe
                  src={`/admin/media/${doc.import.original}/sandbox`}
                  sandbox="allow-scripts"
                  title="Original file, isolated"
                  data-testid="original-frame"
                  className="h-[calc(100vh-5rem)] min-h-[28rem] w-full resize-y rounded border border-parchment"
                />
              </figure>
              <figure className="space-y-1">
                <figcaption className="text-sm font-medium">
                  Imported page {index + 1} (what readers will see)
                </figcaption>
                {loaded ? (
                  <MangaPage
                    page={loaded.page}
                    style={loaded.style}
                    scope="draft"
                    fontClass={mangaFontVariables}
                    label={`Imported page ${index + 1} of ${count}`}
                  />
                ) : (
                  <p role="alert" className="text-sm text-danger">
                    This page could not be loaded or did not pass the checks.
                  </p>
                )}
              </figure>
            </div>
          </PageFrame>
        </section>
      ) : null}
      <section
        aria-labelledby="manga-history-heading"
        className="space-y-2 rounded border border-parchment p-4"
      >
        <h2 id="manga-history-heading" className="font-semibold">
          History
        </h2>
        <p className="text-sm text-ink-muted">
          Every change to the pages is kept. Restoring puts an earlier version into the draft only;
          readers keep the published edition until you confirm and publish again.
        </p>
        <MangaHistory
          workId={workId}
          sectionId={sectionId}
          version={draft.version}
          revisions={revisions}
        />
      </section>
    </div>
  );
}
