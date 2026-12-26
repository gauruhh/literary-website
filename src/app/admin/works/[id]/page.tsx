import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
import { AccessPanel } from "@/features/access/AccessPanel";
import { getWorkAccess } from "@/features/access/queries";
import { WorkStatsPanel } from "@/features/analytics/WorkStatsPanel";
import { COMPLETION_KINDS } from "@/features/completion/completion";
import { EditorLoader } from "@/features/editor/EditorLoader";
import { CoverPanel } from "@/features/media/CoverPanel";
import { PdfPanel } from "@/features/media/PdfPanel";
import { workMedia } from "@/features/media/queries";
import { saveWorkDescription } from "@/features/publishing/actions";
import { WorkDescriptionForm } from "@/features/publishing/forms";
import {
  ChaptersPanel,
  PublicationPanel,
  PublicationStatus,
} from "@/features/publishing/PublicationPanel";
import { getWorkPublication, listChapters } from "@/features/publishing/queries";
import { PartsPanel } from "@/features/structure/PartsPanel";
import { CompletionForm, ReadingDirectionForm } from "@/features/structure/forms";
import {
  coverOptions,
  listParts,
  readingDirection,
  workCompletion,
} from "@/features/structure/queries";
import { WorkTabs } from "@/features/studio/WorkTabs";
import { getTranslationAdmin } from "@/features/translations/queries";
import { TranslationsPanel } from "@/features/translations/TranslationsPanel";
import { getRecoveryKey, getWorkForEditing } from "@/features/works/queries";
import { CHAPTERED_KINDS, EDITABLE_KINDS, KIND_LABELS, LANG_LABELS } from "@/features/works/schema";
import { requireAdminPage } from "@/lib/auth/session";
import { studioDateTime } from "@/lib/studio-dates";

export const metadata: Metadata = { title: "Editor" };

/** A cover is uploaded and processed from this page (the same limit as the media library). */
export const maxDuration = 120;

const NOTICES: Record<string, string> = {
  published: "Published. Readers now see this version.",
  chapterTrashed: "The chapter was moved to Trash. It can be restored from Trash.",
};

/** The request's time, read after the request has started (never during a prerender). */
async function requestTime(): Promise<number> {
  await connection();
  return Date.now();
}

export default async function EditWorkPage({
  params,
  searchParams,
}: PageProps<"/admin/works/[id]">) {
  const viewer = await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [work, publication] = await Promise.all([getWorkForEditing(id), getWorkPublication(id)]);
  if (!work || !publication) notFound();

  const isKind = (kinds: readonly string[]) => kinds.includes(work.kind);
  const editable = isKind(EDITABLE_KINDS);
  const chaptered = isKind(CHAPTERED_KINDS);
  const paged = work.kind === "manga" || work.kind === "illustrated";
  const [query, media, access, translations, chapters, parts, covers, direction, completion, key] =
    await Promise.all([
      searchParams,
      workMedia(work.id),
      // C7: the work's access level, key state and grants (aal2 functions; never the key).
      getWorkAccess(work.id),
      getTranslationAdmin(work.id),
      chaptered ? listChapters(work.id) : [],
      chaptered ? listParts(work.id) : [],
      chaptered ? coverOptions(work.id) : [],
      paged ? readingDirection(work.id) : null,
      // D5: stories, manga and illustrated works may be marked ongoing or complete.
      isKind(COMPLETION_KINDS) ? workCompletion(work.id) : null,
      editable ? getRecoveryKey(viewer.userId) : null,
    ]);
  const notice = Object.keys(NOTICES).find((name) => query[name] === "1");
  const published = publication.status !== "draft";
  const accessDates = Object.fromEntries(
    [access?.keySetAt, access?.lastAlertAt, ...(access?.grants ?? []).map((g) => g.grantedAt)]
      .filter((value): value is string => typeof value === "string")
      .map((value) => [value, studioDateTime(value)]),
  );
  const recentAlert =
    access?.lastAlertAt != null &&
    new Date(access.lastAlertAt).getTime() > (await requestTime()) - 24 * 60 * 60 * 1000;

  const writing = !work.docValid ? (
    <p role="alert" className="studio-notice editor-notice" data-tone="problem">
      The stored draft did not pass validation, so it was not opened and nothing has been changed.
      Report this before editing the work again.
    </p>
  ) : (
    <EditorLoader
      workId={work.id}
      lang={work.lang}
      initialTitle={work.title}
      initialDoc={work.doc}
      initialVersion={work.version}
      initialSavedAt={work.updatedAt}
      userId={viewer.userId}
      recoveryKey={key}
      images={media.images}
    />
  );

  const tabs = [
    ...(editable ? [{ id: "writing", label: "Writing", panel: writing }] : []),
    ...(chaptered
      ? [
          {
            id: "chapters",
            label: "Chapters",
            panel: (
              <>
                <ChaptersPanel
                  workId={work.id}
                  workPublished={published}
                  introduction={editable}
                  chapters={chapters}
                />
                <PartsPanel workId={work.id} parts={parts} covers={covers} />
              </>
            ),
          },
        ]
      : []),
    {
      id: "details",
      label: "Details",
      panel: (
        <>
          <WorkDescriptionForm
            action={saveWorkDescription}
            workId={work.id}
            lang={work.lang}
            description={work.description}
          />
          <CoverPanel
            workId={work.id}
            published={published}
            coverId={media.coverId}
            images={media.images}
          />
          <PdfPanel workId={work.id} published={published} pdf={media.pdf} />
          {direction ? <ReadingDirectionForm workId={work.id} direction={direction} /> : null}
          {completion ? (
            <CompletionForm
              workId={work.id}
              state={completion.state}
              available={completion.available}
            />
          ) : null}
          <PublicationPanel work={publication} />
          <WorkStatsPanel workId={work.id} />
        </>
      ),
    },
    ...(access
      ? [
          {
            id: "access",
            label: "Access",
            panel: (
              <AccessPanel
                target={{ workId: work.id, slug: work.slug, title: work.title }}
                access={access}
                formatDate={accessDates}
                recentAlert={recentAlert}
              />
            ),
          },
        ]
      : []),
    ...(translations
      ? [
          {
            id: "translations",
            label: "Translations",
            panel: <TranslationsPanel workId={work.id} admin={translations} />,
          },
        ]
      : []),
    ...(editable && work.docValid ? [{ id: "history", label: "History" }] : []),
  ];

  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <div className="studio-page work-page">
        {notice ? (
          <p role="status" className="studio-notice editor-notice">
            {NOTICES[notice]}
          </p>
        ) : null}
        <WorkTabs
          title={work.title}
          lang={work.lang === "mixed" ? undefined : work.lang}
          back={
            <Link href="/admin/works" className="studio-back">
              <Icon name="left" className="site-icon" />
              Works
            </Link>
          }
          facts={
            <>
              <PublicationStatus status={publication.status} />
              <span>
                {KIND_LABELS[work.kind]} · {LANG_LABELS[work.lang]}
              </span>
              {access?.level === "protected" ? (
                <span className="work-protected">
                  <Icon name="lock" className="site-icon" />
                  Protected
                </span>
              ) : null}
              <code>{work.slug}</code>
            </>
          }
          actions={
            <Link href={`/admin/works/${work.id}/preview`} className="button">
              Preview and publish
            </Link>
          }
          tabs={tabs}
        />
      </div>
    </>
  );
}
