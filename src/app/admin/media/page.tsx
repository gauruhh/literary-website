import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
import { LibraryPicture } from "@/features/media/CoverPanel";
import {
  filterMedia,
  inUse,
  MEDIA_SHOW,
  mediaHref,
  parseMediaFilter,
} from "@/features/media/filter";
import { MediaUploader } from "@/features/media/MediaUploader";
import {
  copiesOf,
  listMedia,
  listOrphans,
  storageUse,
  type MediaItem,
  type Orphan,
  type StorageUse,
} from "@/features/media/queries";
import { formatBytes } from "@/features/media/schema";
import { usedNow } from "@/features/media/uses";
import { listWorks } from "@/features/works/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { studioDateTime } from "@/lib/studio-dates";

export const metadata: Metadata = { title: "Media" };

/*
 * Processing an upload (decode, resize, PDF check) can take tens of seconds on a 1 vCPU
 * function; the Server Actions of this page may run for up to two minutes (Vercel Hobby
 * allows 300 s).
 */
export const maxDuration = 120;

/*
 * The media library (Phase 3 M5; P7-7 F): upload, every file by its picture, what is not used,
 * storage, and a read-only report of files without a record. Details, alternative text, covers
 * and deletion are on each file's own page.
 */
export default async function MediaPage({ searchParams }: PageProps<"/admin/media">) {
  const viewer = await requireAdminPage();
  const [query, media, used, works, use, orphans] = await Promise.all([
    searchParams,
    listMedia(),
    usedNow(),
    listWorks(),
    storageUse(),
    listOrphans(),
  ]);
  const filter = parseMediaFilter(query);
  const shown = filterMedia(media, filter, used);

  return (
    <>
      <AdminNav current="/admin/media" userId={viewer.userId} />
      <div className="studio-page">
        <header className="studio-head">
          <div>
            <h1>Media</h1>
            <p>
              Originals are private. Readers only ever get smaller copies, and only while a
              published work uses them.
            </p>
          </div>
        </header>
        {query.deleted === "1" || query.deleted === "partly" ? (
          <p role="status" className="studio-notice" data-testid="media-deleted">
            {query.deleted === "1"
              ? "The file was deleted."
              : "The file was deleted from the library, but part of it could not be removed from storage. It is private and listed under “Files without a record”."}
          </p>
        ) : null}

        <MediaUploader
          works={works.map((work) => ({ id: work.id, label: `${work.title} (${work.slug})` }))}
        />

        <section aria-labelledby="files-heading" className="studio-section">
          <h2 id="files-heading">Files</h2>
          {media.length === 0 ? (
            <p className="studio-note">No files yet.</p>
          ) : (
            <>
              <nav aria-label="Files by type" className="works-tabs">
                {Object.entries(MEDIA_SHOW).map(([show, name]) => (
                  <Link
                    key={show}
                    href={mediaHref(filter, { show: show as keyof typeof MEDIA_SHOW })}
                    aria-current={show === filter.show ? "page" : undefined}
                  >
                    {name}
                  </Link>
                ))}
              </nav>
              <Form action="/admin/media" role="search" className="works-filter">
                {filter.show !== "all" ? (
                  <input type="hidden" name="show" value={filter.show} />
                ) : null}
                <div className="works-search">
                  <label htmlFor="media-q">Find a file by name</label>
                  <input
                    key={filter.q}
                    id="media-q"
                    name="q"
                    type="search"
                    maxLength={200}
                    defaultValue={filter.q}
                    autoComplete="off"
                  />
                  <button type="submit" aria-label="Search the files">
                    <Icon name="search" className="site-icon" />
                  </button>
                </div>
                {filter.q ? (
                  <Link href={mediaHref(filter, { q: "" })} className="studio-link">
                    Clear the search
                  </Link>
                ) : null}
              </Form>
              {used === null ? (
                <p role="alert" className="studio-error">
                  Which files are in use could not be checked. Reload the page to try again.
                </p>
              ) : null}
              <p role="status" className="studio-note">
                {shown.length === 1 ? "1 file" : `${shown.length} files`}
                {filter.show === "unused"
                  ? ". No cover, text or manga page uses them now; a saved version still might, which each file’s page says."
                  : ""}
              </p>
              {shown.length === 0 ? (
                <p>No file matches.</p>
              ) : (
                <ul className="picture-grid media-grid" data-testid="media-list">
                  {shown.map((item) => (
                    <MediaCard
                      key={item.id}
                      item={item}
                      used={used ? inUse(used, item) : undefined}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        <StorageSection use={use} orphans={orphans} />

        <section aria-labelledby="manga-check" className="studio-section">
          <h2 id="manga-check">Manga pages</h2>
          <p className="studio-note">
            Manga pages are added inside a manga chapter.{" "}
            <Link href="/admin/media/manga-check" className="underline underline-offset-4">
              Check an HTML or SVG file without uploading it
            </Link>
          </p>
        </section>
      </div>
    </>
  );
}

function MediaCard({ item, used }: { item: MediaItem; used: boolean | undefined }) {
  return (
    <li data-testid="media-item" data-media-id={item.id}>
      <Link href={`/admin/media/${item.id}`}>
        {item.kind === "image" ? (
          <LibraryPicture image={{ copies: copiesOf(item) }} alt="" />
        ) : (
          <span className="media-document">
            <Icon name="book" className="site-icon" />
            PDF
          </span>
        )}
        <span dir="auto">{item.filename}</span>
        <span className="studio-note">
          {formatBytes(item.bytes)}
          {used === undefined ? "" : used ? " · in use" : " · not used"}
        </span>
      </Link>
    </li>
  );
}

function StorageSection({ use, orphans }: { use: StorageUse | null; orphans: Orphan[] | null }) {
  return (
    <section aria-labelledby="storage-heading" className="studio-section" data-testid="storage-use">
      <h2 id="storage-heading">Storage</h2>
      {use ? (
        <>
          <p>
            {formatBytes(use.used)} of {formatBytes(use.budget)} used.
          </p>
          <meter
            min={0}
            max={use.budget}
            low={use.budget * 0.7}
            high={use.budget * 0.9}
            optimum={0}
            value={use.used}
            aria-label="Storage used"
          />
          <ul className="studio-note">
            {use.buckets.map((bucket) => (
              <li key={bucket.bucket}>
                {bucket.bucket}: {bucket.objects} file{bucket.objects === 1 ? "" : "s"},{" "}
                {formatBytes(bucket.bytes)}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p role="alert" className="studio-error">
          Storage use could not be loaded.
        </p>
      )}
      <div data-testid="orphans">
        <h3>Files without a record</h3>
        <p className="studio-note">
          Left in private storage by an interrupted upload or deletion (an upload in progress also
          appears here briefly). Visitors never see them. This report only lists them.
        </p>
        {orphans === null ? (
          <p role="alert" className="studio-error">
            The report could not be made.
          </p>
        ) : orphans.length === 0 ? (
          <p>None.</p>
        ) : (
          <ul className="media-orphans">
            {orphans.map((orphan) => (
              <li key={orphan.name}>
                <code>{orphan.name}</code> · {formatBytes(orphan.bytes)}
                {orphan.createdAt ? ` · ${studioDateTime(orphan.createdAt)}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
