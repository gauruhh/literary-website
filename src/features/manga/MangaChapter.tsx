import Link from "next/link";
import { mangaFontVariables } from "@/styles/fonts";
import { ConfirmImportForm } from "./forms";
import { MangaImporter, ReportList } from "./MangaImporter";
import { MangaPage } from "./MangaPage";
import { getMangaDraft, loadMangaPage } from "./queries";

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
          <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
            {index > 0 ? (
              <Link href={href(index)} className="underline underline-offset-4">
                Previous page
              </Link>
            ) : null}
            <span>
              Page {index + 1} of {count}
            </span>
            {index < count - 1 ? (
              <Link href={href(index + 2)} className="underline underline-offset-4">
                Next page
              </Link>
            ) : null}
          </nav>
          <div className="grid gap-4 lg:grid-cols-2">
            <figure className="space-y-1">
              <figcaption className="text-sm font-medium">
                Original file (isolated, its own scripts)
              </figcaption>
              <iframe
                src={`/admin/media/${doc.import.original}/sandbox`}
                sandbox="allow-scripts"
                title="Original file, isolated"
                data-testid="original-frame"
                className="h-[80vh] w-full rounded border border-parchment"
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
        </section>
      ) : null}
    </div>
  );
}
