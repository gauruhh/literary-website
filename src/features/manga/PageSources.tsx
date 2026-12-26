"use client";

import { useId } from "react";
import { adminStyles } from "@/components/admin/styles";
import { useStudioAction } from "@/components/admin/use-studio-action";
import { useHydrated } from "@/lib/react/use-hydrated";
import { addImagePages, addPdfPages, type PagesState } from "./page-actions";

export type ImageSource = { id: string; filename: string; inChapter: boolean };
export type PdfSource = { id: string; filename: string; pages: number; inChapter: boolean };

function Outcome({ state }: { state: PagesState }) {
  return state.error ? (
    <p role="alert" className="studio-error">
      {state.error}
    </p>
  ) : (
    <p role="status" className="studio-note">
      {state.done ?? ""}
    </p>
  );
}

/** Choose uploaded images or a PDF of this work to add as pages (plan requirement 6). */
export function PageSources({
  workId,
  sectionId,
  version,
  images,
  pdfs,
}: {
  workId: string;
  sectionId: string;
  version: number;
  images: ImageSource[];
  pdfs: PdfSource[];
}) {
  const hydrated = useHydrated();
  const [imageState, addImages, addingImages, keepAddImages] = useStudioAction(addImagePages);
  const [pdfState, addPdf, addingPdf, keepAddPdf] = useStudioAction(addPdfPages);
  const id = useId();
  const hidden = (
    <>
      <input type="hidden" name="workId" value={workId} />
      <input type="hidden" name="sectionId" value={sectionId} />
      <input type="hidden" name="version" value={version} />
    </>
  );
  return (
    <div className="space-y-6">
      <form
        action={addImages}
        ref={keepAddImages}
        className="space-y-2"
        data-testid="add-image-pages"
      >
        {hidden}
        <fieldset className="space-y-1">
          <legend className="font-medium">Images of this work</legend>
          {images.length === 0 ? (
            <p className="studio-note">No images uploaded to this work yet.</p>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {images.map((image) => (
                <li key={image.id}>
                  <label className="flex min-h-6 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="media"
                      value={image.id}
                      disabled={!hydrated}
                      className="h-4 w-4"
                    />
                    <span className="break-all">{image.filename}</span>
                    {image.inChapter ? (
                      <span className="text-ink-muted">(already a page)</span>
                    ) : null}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <p className="studio-note">
          Chosen images are added after the existing pages, ordered by file name; adjust the order
          below.
        </p>
        <button
          type="submit"
          className={adminStyles.secondary}
          disabled={!hydrated || addingImages || images.length === 0}
        >
          {addingImages ? "Adding…" : "Add the chosen images as pages"}
        </button>
        <Outcome state={imageState} />
      </form>

      <form action={addPdf} ref={keepAddPdf} className="space-y-2" data-testid="add-pdf-pages">
        {hidden}
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${id}-pdf`} className="font-medium">
            PDF of this work
          </label>
          <select
            id={`${id}-pdf`}
            name="media"
            required
            defaultValue=""
            className={adminStyles.field}
            disabled={!hydrated || pdfs.length === 0}
          >
            <option value="" disabled>
              {pdfs.length === 0 ? "No PDFs uploaded to this work yet" : "Choose a PDF"}
            </option>
            {pdfs.map((pdf) => (
              <option key={pdf.id} value={pdf.id}>
                {pdf.filename} ({pdf.pages} page{pdf.pages === 1 ? "" : "s"})
                {pdf.inChapter ? " (already used)" : ""}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className={adminStyles.secondary}
          disabled={!hydrated || addingPdf || pdfs.length === 0}
        >
          {addingPdf ? "Adding…" : "Add every page of the PDF"}
        </button>
        <Outcome state={pdfState} />
      </form>
    </div>
  );
}
