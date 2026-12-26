import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
import {
  AltTextForm,
  AttachButton,
  DeleteMediaForm,
  PdfDownloadButton,
  SharedCoverForm,
} from "@/features/media/forms";
import { copiesOf, listMedia, type MediaItem } from "@/features/media/queries";
import { formatBytes } from "@/features/media/schema";
import { usesOf, type MediaUse } from "@/features/media/uses";
import { listWorks } from "@/features/works/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { studioDateTime } from "@/lib/studio-dates";

export const metadata: Metadata = { title: "Media file" };

/** One file of the library (P7-7 F): what it is, where it is used, its texts, and deletion. */
export default async function MediaItemPage({ params }: PageProps<"/admin/media/[id]">) {
  const viewer = await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [media, works] = await Promise.all([listMedia(), listWorks()]);
  const item = media.find((candidate) => candidate.id === id);
  if (!item) notFound();
  const uses = await usesOf(id, item.derived[0]?.id);
  const image = item.kind === "image";
  const owner = item.workId ? works.find((work) => work.id === item.workId) : undefined;
  const published = owner?.status === "published";
  const copies = copiesOf(item);
  const picture = copies.find((copy) => copy.width >= 900) ?? copies.at(-1);
  const coverName = new Map(
    media.flatMap((other) => other.coverOf.map((workId) => [workId, other.filename] as const)),
  );

  return (
    <>
      <AdminNav current="/admin/media" userId={viewer.userId} />
      <div className="studio-page">
        <header>
          <Link href="/admin/media" className="studio-back">
            <Icon name="left" className="site-icon" />
            Media
          </Link>
          <div className="studio-head">
            <h1 dir="auto" className="media-name">
              {item.filename}
            </h1>
            <a className="button button-quiet" href={`/admin/media/${item.id}/original`}>
              Download original
            </a>
          </div>
        </header>

        <div className="media-file">
          {image && picture ? (
            <figure className="cover-frame">
              {/* eslint-disable-next-line @next/next/no-img-element -- private media route */}
              <img
                src={`/media/${picture.id}`}
                width={picture.width}
                height={picture.height}
                alt={item.altEn || item.altNe || "This picture has no alternative text yet."}
              />
            </figure>
          ) : null}
          <dl className="studio-facts">
            <dt>Type</dt>
            <dd>
              {image ? "Image" : "PDF"} ({item.mime})
            </dd>
            <dt>Size</dt>
            <dd>
              {item.width && item.height ? `${item.width} × ${item.height} px, ` : ""}
              {item.pages ? `${item.pages} page${item.pages === 1 ? "" : "s"}, ` : ""}
              {formatBytes(item.bytes)}
            </dd>
            <dt>Added</dt>
            <dd>{studioDateTime(item.createdAt)}</dd>
            <dt>Belongs to</dt>
            <dd>
              {owner ? (
                <Link
                  href={`/admin/works/${owner.id}`}
                  lang={owner.lang === "mixed" ? undefined : owner.lang}
                  className="underline underline-offset-4"
                >
                  {owner.title}
                </Link>
              ) : item.workId ? (
                "A work in Trash"
              ) : (
                "Shared (any work can use it)"
              )}
            </dd>
            <dt>Readers get</dt>
            <dd>
              {image
                ? item.derived.map((d) => `${d.width} px (${formatBytes(d.bytes)})`).join(", ")
                : "an unchanged copy of the checked PDF"}
            </dd>
            <dt>Fingerprint</dt>
            <dd>
              SHA-256 <code title={item.sha256}>{item.sha256.slice(0, 12)}…</code>
            </dd>
          </dl>
        </div>

        <section aria-labelledby="uses" className="studio-section" data-testid="media-uses">
          <h2 id="uses">Where it is used</h2>
          {uses === null ? (
            <p role="alert" className="studio-error">
              This could not be checked. Reload the page to try again.
            </p>
          ) : uses.length === 0 ? (
            <p>Nowhere.</p>
          ) : (
            <ul className="media-uses">
              {uses.map((use) => (
                <Use key={use.id} use={use} />
              ))}
            </ul>
          )}
          <div className="studio-actions">
            {owner ? (
              <OwnerButtons
                item={item}
                owner={{ id: owner.id, slug: owner.slug }}
                published={published}
              />
            ) : null}
            {image && item.workId === null
              ? works
                  .filter((work) => item.coverOf.includes(work.id))
                  .map((work) => (
                    <AttachButton
                      key={work.id}
                      workId={work.id}
                      slot="cover"
                      mediaId=""
                      label={`Remove as cover of ${work.slug}`}
                      filename={item.filename}
                      published={work.status === "published"}
                    />
                  ))
              : null}
          </div>
          {/* A shared image belongs to no work, so it may be the cover of any (COVER-03). */}
          {image && item.workId === null && works.length > 0 ? (
            <SharedCoverForm
              mediaId={item.id}
              filename={item.filename}
              works={works
                .filter((work) => !item.coverOf.includes(work.id))
                .map((work) => ({
                  id: work.id,
                  title: work.title,
                  slug: work.slug,
                  published: work.status === "published",
                  cover: coverName.get(work.id),
                }))}
            />
          ) : null}
        </section>

        {image ? (
          <section aria-labelledby="alt" className="studio-section">
            <h2 id="alt">Alternative text</h2>
            <p className="studio-note">
              What the picture shows, for readers who cannot see it. A picture placed inside a text
              has its own.
            </p>
            <AltTextForm id={item.id} altNe={item.altNe} altEn={item.altEn} />
          </section>
        ) : null}

        <section aria-labelledby="delete" className="studio-section" data-testid="media-delete">
          <h2 id="delete">Delete</h2>
          {uses?.length === 0 ? (
            <>
              <p className="studio-note">
                Nothing uses this file. Deleting removes it and its copies for good; download the
                original first if you may want it again.
              </p>
              <DeleteMediaForm id={item.id} filename={item.filename} />
            </>
          ) : (
            <p className="studio-note">
              {uses === null
                ? "Only possible once it is known where the file is used."
                : "Only a file that nothing uses can be deleted: no work, draft, saved version, collection or work in Trash."}
            </p>
          )}
        </section>
      </div>
    </>
  );
}

function Use({ use }: { use: MediaUse }) {
  const href = use.inTrash
    ? "/admin/trash"
    : use.type === "work"
      ? `/admin/works/${use.id}`
      : `/admin/collections/${use.id}`;
  return (
    <li>
      <Link href={href} lang={use.lang ?? undefined} className="studio-row-title">
        {use.title}
      </Link>
      <span className="studio-note">
        {use.type === "collection" ? "Collection: " : ""}
        {use.as.join(", ")}
        {use.inTrash ? " (in Trash)" : ""}
      </span>
    </li>
  );
}

function OwnerButtons({
  item,
  owner,
  published,
}: {
  item: MediaItem;
  owner: { id: string; slug: string };
  published: boolean;
}) {
  const slot = item.kind === "image" ? "cover" : "pdf";
  const set = (slot === "cover" ? item.coverOf : item.pdfOf).includes(owner.id);
  const label =
    slot === "cover"
      ? set
        ? "Remove as cover"
        : `Use as cover of ${owner.slug}`
      : set
        ? "Remove as the work's PDF"
        : `Use as the PDF of ${owner.slug}`;
  return (
    <>
      <AttachButton
        workId={owner.id}
        slot={slot}
        mediaId={set ? "" : item.id}
        label={label}
        filename={item.filename}
        published={published}
      />
      {slot === "pdf" && set ? (
        <PdfDownloadButton
          workId={owner.id}
          allowed={item.downloadAllowed === true}
          published={published}
        />
      ) : null}
    </>
  );
}
