import Link from "next/link";
import { AttachButton, PdfDownloadButton } from "./forms";
import type { MediaItem } from "./queries";
import { formatBytes } from "./schema";

/** The work's PDF edition on its own page: what readers get, and whether they may download it. */
export function PdfPanel({
  workId,
  published,
  pdf,
}: {
  workId: string;
  published: boolean;
  pdf: MediaItem | null;
}) {
  return (
    <section aria-labelledby="work-pdf" className="studio-section" data-testid="pdf-panel">
      <h2 id="work-pdf">PDF edition</h2>
      {pdf ? (
        <>
          <p>
            <span dir="auto">{pdf.filename}</span>{" "}
            <span className="studio-note">
              {pdf.pages ? `${pdf.pages} page${pdf.pages === 1 ? "" : "s"} · ` : ""}
              {formatBytes(pdf.bytes)}
            </span>
          </p>
          <PdfDownloadButton
            workId={workId}
            allowed={pdf.downloadAllowed === true}
            published={published}
          />
          <AttachButton
            workId={workId}
            slot="pdf"
            mediaId=""
            label="Remove as the work's PDF"
            filename={pdf.filename}
            published={published}
          />
        </>
      ) : (
        <p className="studio-note">
          This work has no PDF. To add one, upload it for this work in the{" "}
          <Link href="/admin/media" className="underline underline-offset-4">
            media library
          </Link>
          , then choose “Use as the PDF”.
        </p>
      )}
    </section>
  );
}
