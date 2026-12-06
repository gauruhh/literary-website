import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { EditorLoader } from "@/features/editor/EditorLoader";
import { ChaptersPanel, PublicationPanel } from "@/features/publishing/PublicationPanel";
import { PartsPanel } from "@/features/structure/PartsPanel";
import { ReadingDirectionForm } from "@/features/structure/forms";
import { coverOptions, listParts, readingDirection } from "@/features/structure/queries";
import { getWorkPublication, listChapters } from "@/features/publishing/queries";
import { getRecoveryKey, getWorkForEditing } from "@/features/works/queries";
import { CHAPTERED_KINDS, EDITABLE_KINDS, KIND_LABELS, LANG_LABELS } from "@/features/works/schema";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Editor" };

const NOTICES: Record<string, string> = {
  published: "Published. Readers now see this version.",
  chapterTrashed: "The chapter was moved to Trash. It can be restored from Trash.",
};

export default async function EditWorkPage({
  params,
  searchParams,
}: PageProps<"/admin/works/[id]">) {
  const viewer = await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [work, publication] = await Promise.all([getWorkForEditing(id), getWorkPublication(id)]);
  if (!work || !publication) notFound();
  const query = await searchParams;
  const notice = Object.keys(NOTICES).find((key) => query[key] === "1");

  const editable = (EDITABLE_KINDS as readonly string[]).includes(work.kind);
  const chaptered = (CHAPTERED_KINDS as readonly string[]).includes(work.kind);
  const chapters = chaptered ? await listChapters(work.id) : [];
  const [parts, covers] = chaptered
    ? await Promise.all([listParts(work.id), coverOptions(work.id)])
    : [[], []];
  const paged = work.kind === "manga" || work.kind === "illustrated";
  const direction = paged ? await readingDirection(work.id) : "ltr";

  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <div className="space-y-6">
        <p className="text-sm text-ink-muted">
          <Link href="/admin/works" className="underline underline-offset-4">
            Works
          </Link>{" "}
          / {KIND_LABELS[work.kind]} · {LANG_LABELS[work.lang]} · <code>{work.slug}</code>
        </p>
        <PublicationPanel work={publication} notice={notice ? NOTICES[notice] : undefined} />
        {!work.docValid ? (
          <p role="alert" className="rounded border border-danger p-3 text-danger">
            The stored draft did not pass validation, so it was not opened and nothing has been
            changed. Report this before editing the work again.
          </p>
        ) : editable ? (
          <EditorLoader
            workId={work.id}
            lang={work.lang}
            initialTitle={work.title}
            initialDoc={work.doc}
            initialVersion={work.version}
            initialSavedAt={work.updatedAt}
            userId={viewer.userId}
            recoveryKey={await getRecoveryKey(viewer.userId)}
          />
        ) : (
          <p>
            {work.kind === "manga" || work.kind === "illustrated"
              ? "This work is made of chapters. Create a chapter below, then import its pages."
              : "This form is edited with tools that arrive in a later milestone."}
          </p>
        )}
        {chaptered ? (
          <ChaptersPanel
            workId={work.id}
            workPublished={publication.status !== "draft"}
            chapters={chapters}
          />
        ) : null}
        {chaptered ? <PartsPanel workId={work.id} parts={parts} covers={covers} /> : null}
        {paged ? <ReadingDirectionForm workId={work.id} direction={direction} /> : null}
      </div>
    </>
  );
}
