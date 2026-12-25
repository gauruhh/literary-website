import Link from "next/link";
import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/AdminNav";
import { adminStyles } from "@/components/admin/styles";
import {
  AltTextForm,
  AttachButton,
  PdfDownloadButton,
  SharedCoverForm,
  type CoverWork,
} from "@/features/media/forms";
import { MediaUploader } from "@/features/media/MediaUploader";
import { listMedia, listOrphans, storageUse, type MediaItem } from "@/features/media/queries";
import { formatBytes } from "@/features/media/schema";
import { listWorks } from "@/features/works/queries";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Media" };

/*
 * Processing an upload (decode, resize, PDF check) can take tens of seconds on a 1 vCPU
 * function; the Server Actions of this page may run for up to two minutes (Vercel Hobby
 * allows 300 s).
 */
export const maxDuration = 120;

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/*
 * Media panel (Phase 3 M5 checkpoint 2): upload, file details, alternative text, covers and
 * PDFs of works, storage use, and a read-only report of files without a record. Functional
 * and accessible; the visual design comes later.
 */
export default async function MediaPage() {
  const viewer = await requireAdminPage();
  const [media, works, use, orphans] = await Promise.all([
    listMedia(),
    listWorks(),
    storageUse(),
    listOrphans(),
  ]);
  const workById = new Map(works.map((work) => [work.id, work]));
  const workOptions = works.map((work) => ({ id: work.id, label: `${work.title} (${work.slug})` }));
  const coverName = new Map(
    media.flatMap((item) => item.coverOf.map((workId) => [workId, item.filename] as const)),
  );
  const coverWorks: CoverWork[] = works.map((work) => ({
    id: work.id,
    title: work.title,
    slug: work.slug,
    published: work.status === "published",
    cover: coverName.get(work.id),
  }));

  return (
    <>
      <AdminNav current="/admin/media" userId={viewer.userId} />
      <div className="space-y-10">
        <div className="space-y-2">
          <h1 className="font-display text-3xl">Media</h1>
          <p className="text-ink-muted">
            Originals are stored privately and never shown to visitors. Readers only ever get the
            derived copies, and only while a published work uses them.
          </p>
          <p>
            <Link href="/admin/media/manga-check" className={adminStyles.link}>
              Check an HTML or SVG manga file without uploading it
            </Link>{" "}
            (manga pages are imported inside a manga chapter).
          </p>
        </div>

        <section aria-labelledby="storage-heading" className="space-y-2" data-testid="storage-use">
          <h2 id="storage-heading" className="font-display text-2xl">
            Storage
          </h2>
          {use ? (
            <>
              <p>
                {formatBytes(use.used)} of {formatBytes(use.budget)} used.
              </p>
              <meter
                className="w-full"
                min={0}
                max={use.budget}
                low={use.budget * 0.7}
                high={use.budget * 0.9}
                optimum={0}
                value={use.used}
                aria-label="Storage used"
              />
              <ul className="text-sm text-ink-muted">
                {use.buckets.map((bucket) => (
                  <li key={bucket.bucket}>
                    {bucket.bucket}: {bucket.objects} file{bucket.objects === 1 ? "" : "s"},{" "}
                    {formatBytes(bucket.bytes)}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p role="alert">Storage use could not be loaded.</p>
          )}
        </section>

        <MediaUploader works={workOptions} />

        <section aria-labelledby="files-heading" className="space-y-4">
          <h2 id="files-heading" className="font-display text-2xl">
            Files
          </h2>
          {media.length === 0 ? (
            <p className="text-ink-muted">No files yet.</p>
          ) : (
            <ul className="divide-y divide-parchment" data-testid="media-list">
              {media.map((item) => (
                <MediaEntry
                  key={item.id}
                  item={item}
                  work={item.workId ? workById.get(item.workId) : undefined}
                  coverWorks={coverWorks}
                />
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="orphans-heading" className="space-y-2" data-testid="orphans">
          <h2 id="orphans-heading" className="font-display text-2xl">
            Files without a record
          </h2>
          <p className="text-sm text-ink-muted">
            Files in private storage that no media record points to, for example after an
            interrupted upload (an upload in progress also appears here briefly). They are never
            shown to visitors. This report only lists them; nothing is deleted.
          </p>
          {orphans === null ? (
            <p role="alert">The report could not be made.</p>
          ) : orphans.length === 0 ? (
            <p>None.</p>
          ) : (
            <ul className="text-sm">
              {orphans.map((orphan) => (
                <li key={orphan.name}>
                  <code>{orphan.name}</code> · {formatBytes(orphan.bytes)}
                  {orphan.createdAt ? ` · ${dateTime.format(new Date(orphan.createdAt))} UTC` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function MediaEntry({
  item,
  work,
  coverWorks,
}: {
  item: MediaItem;
  work: { id: string; slug: string; title: string; status: string } | undefined;
  /** Every work, for a shared image's cover list. */
  coverWorks: CoverWork[];
}) {
  // A shared image belongs to no work, so it may be the cover of any (COVER-03).
  const shared = item.kind === "image" && item.workId === null;
  const isCover = work ? item.usedAs.includes(`cover of ${work.slug}`) : false;
  const isPdf = work ? item.usedAs.includes(`PDF of ${work.slug}`) : false;
  const published = work?.status === "published";
  return (
    <li className="space-y-3 py-5" data-testid="media-item" data-media-id={item.id}>
      <div>
        <p className="font-medium" dir="auto">
          {item.filename}
        </p>
        <p className="text-sm text-ink-muted">
          {item.kind === "image" ? "Image" : "PDF"} · {item.mime} · {formatBytes(item.bytes)}
          {item.width && item.height ? ` · ${item.width} × ${item.height} px` : ""}
          {item.pages ? ` · ${item.pages} page${item.pages === 1 ? "" : "s"}` : ""} · added{" "}
          {dateTime.format(new Date(item.createdAt))} UTC
        </p>
        <p className="text-sm text-ink-muted">
          {work ? `Belongs to ${work.title} (${work.slug})` : "Shared image"}
          {item.usedAs.length > 0 ? ` · used as ${item.usedAs.join(", ")}` : " · not used yet"}
        </p>
        <p className="text-sm text-ink-muted">
          Served copies:{" "}
          {item.kind === "image"
            ? item.derived.map((d) => `${d.width} px (${formatBytes(d.bytes)})`).join(", ")
            : "an unchanged copy of the checked PDF"}{" "}
          · SHA-256 <code title={item.sha256}>{item.sha256.slice(0, 12)}…</code>
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <a className={adminStyles.link} href={`/admin/media/${item.id}/original`}>
          Download original
        </a>
        {work && item.kind === "image" && (
          <AttachButton
            workId={work.id}
            slot="cover"
            mediaId={isCover ? "" : item.id}
            label={isCover ? "Remove as cover" : `Use as cover of ${work.slug}`}
            filename={item.filename}
            published={published}
          />
        )}
        {shared &&
          coverWorks
            .filter((candidate) => item.coverOf.includes(candidate.id))
            .map((user) => (
              <AttachButton
                key={user.id}
                workId={user.id}
                slot="cover"
                mediaId=""
                label={`Remove as cover of ${user.slug}`}
                filename={item.filename}
                published={user.published}
              />
            ))}
        {work && item.kind === "pdf" && (
          <AttachButton
            workId={work.id}
            slot="pdf"
            mediaId={isPdf ? "" : item.id}
            label={isPdf ? "Remove as the work's PDF" : `Use as the PDF of ${work.slug}`}
            filename={item.filename}
            published={published}
          />
        )}
        {work && isPdf && (
          <PdfDownloadButton
            workId={work.id}
            allowed={item.downloadAllowed === true}
            published={published}
          />
        )}
      </div>
      {shared && coverWorks.length > 0 && (
        <SharedCoverForm
          mediaId={item.id}
          filename={item.filename}
          works={coverWorks.filter((candidate) => !item.coverOf.includes(candidate.id))}
        />
      )}
      {item.kind === "image" && <AltTextForm id={item.id} altNe={item.altNe} altEn={item.altEn} />}
    </li>
  );
}
