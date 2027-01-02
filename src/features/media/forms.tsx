"use client";

import { useId, useState } from "react";
import { publicChange, question } from "@/components/admin/question";
import { useConfirmedSubmit } from "@/components/ui/use-confirmed-submit";
import { adminStyles } from "@/components/admin/styles";
import { useStudioAction } from "@/components/admin/use-studio-action";
import { useHydrated } from "@/lib/react/use-hydrated";
import {
  deleteMedia,
  saveAltText,
  setPdfDownload,
  setWorkMedia,
  type MediaActionState,
} from "./actions";

/* Small forms of the media panel. Outcomes are announced; the server re-checks everything. */

function Outcome({ state }: { state: MediaActionState }) {
  if (state.error) {
    return (
      <p role="alert" className="studio-error">
        {state.error}
      </p>
    );
  }
  return (
    <p role="status" className="studio-note">
      {state.done ?? ""}
    </p>
  );
}

/** Alternative text in Nepali and English (each field keeps its own `lang`). */
export function AltTextForm({ id, altNe, altEn }: { id: string; altNe: string; altEn: string }) {
  const [state, action, pending, keep] = useStudioAction(saveAltText);
  const hydrated = useHydrated();
  const ne = useId();
  const en = useId();
  return (
    <form action={action} ref={keep} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <div>
        <label htmlFor={ne} className="text-sm font-medium">
          Alternative text (Nepali)
        </label>
        <textarea
          id={ne}
          name="altNe"
          lang="ne"
          rows={2}
          maxLength={1000}
          defaultValue={altNe}
          className={adminStyles.field}
        />
      </div>
      <div>
        <label htmlFor={en} className="text-sm font-medium">
          Alternative text (English)
        </label>
        <textarea
          id={en}
          name="altEn"
          lang="en"
          rows={2}
          maxLength={1000}
          defaultValue={altEn}
          className={adminStyles.field}
        />
      </div>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Saving…" : "Save alternative text"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

/** FR-11: turns readers' PDF downloads on or off for the work (default off). */
export function PdfDownloadButton({
  workId,
  allowed,
  published,
}: {
  workId: string;
  allowed: boolean;
  published: boolean;
}) {
  const [state, action, pending] = useStudioAction(setPdfDownload);
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    published ? publicChange(allowed ? "Turn off downloads" : "Allow downloads") : null,
  );
  const hydrated = useHydrated();
  return (
    <form action={action} className="inline-flex flex-col gap-1" onSubmit={onSubmit}>
      <input type="hidden" name="workId" value={workId} />
      <input type="hidden" name="allowed" value={allowed ? "false" : "true"} />
      <p className="studio-note" data-testid="pdf-download-state">
        {allowed ? "Readers may download this PDF." : "Readers cannot download this PDF."}
      </p>
      <button type="submit" className={adminStyles.small} disabled={pending || !hydrated}>
        {pending ? "Working…" : allowed ? "Turn off PDF downloads" : "Allow PDF downloads"}
      </button>
      <Outcome state={state} />
      {confirmDialog}
    </form>
  );
}

/**
 * Sets this file as a work's cover or PDF, or clears it. On a published work the change is
 * public at once, so the button asks first.
 */
export function AttachButton({
  workId,
  slot,
  mediaId,
  label,
  filename,
  published,
}: {
  workId: string;
  slot: "cover" | "pdf";
  mediaId: string;
  label: string;
  /** Names the file in the accessible name: several files of one work have the same button. */
  filename: string;
  published: boolean;
}) {
  const [state, action, pending] = useStudioAction(setWorkMedia);
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    published ? publicChange(mediaId ? "Use it" : "Remove it") : null,
  );
  const hydrated = useHydrated();
  return (
    <form action={action} className="inline-flex flex-col gap-1" onSubmit={onSubmit}>
      <input type="hidden" name="workId" value={workId} />
      <input type="hidden" name="slot" value={slot} />
      <input type="hidden" name="mediaId" value={mediaId} />
      <button
        type="submit"
        className={adminStyles.small}
        disabled={pending || !hydrated}
        aria-label={pending ? undefined : `${label}: ${filename}`}
      >
        {pending ? "Working…" : label}
      </button>
      <Outcome state={state} />
      {confirmDialog}
    </form>
  );
}

/** A work as the cover list offers it. */
export type CoverWork = {
  id: string;
  title: string;
  slug: string;
  published: boolean;
  /** The file name of its present cover, if it has one. */
  cover?: string | undefined;
};

/**
 * COVER-03: a shared image as the cover of a chosen work, without uploading it again. Only the
 * chosen work's reference changes: the image stays shared, and an earlier cover's file stays in
 * the library. It asks first when readers would see the change, or when a cover is replaced.
 */
export function SharedCoverForm({
  mediaId,
  filename,
  works,
}: {
  mediaId: string;
  filename: string;
  works: CoverWork[];
}) {
  const [state, action, pending, keep] = useStudioAction(setWorkMedia);
  const [workId, setWorkId] = useState("");
  const hydrated = useHydrated();
  const id = useId();
  // Once set, the work leaves the list (it already has this cover) and the choice is empty again.
  const work = works.find((candidate) => candidate.id === workId);
  const effect = work
    ? [
        work.published
          ? "This work is published: readers will see the change at once."
          : "This work is not published: readers see nothing yet.",
        work.cover ? `It replaces the present cover (${work.cover}); that file is kept.` : "",
      ]
        .filter(Boolean)
        .join(" ")
    : "";
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    work && (work.published || work.cover)
      ? question(`Use ${filename} as the cover of “${work.title}”? ${effect}`, "Use as cover")
      : null,
  );
  return (
    <form
      action={action}
      ref={keep}
      className="space-y-2"
      data-testid="shared-cover-form"
      onSubmit={onSubmit}
    >
      <input type="hidden" name="slot" value="cover" />
      <input type="hidden" name="mediaId" value={mediaId} />
      <label htmlFor={`${id}-work`} className="text-sm font-medium">
        Use as the cover of a work
      </label>
      <select
        id={`${id}-work`}
        name="workId"
        required
        // Before hydration a choice would be lost: offered only once it is kept.
        disabled={!hydrated}
        value={work ? workId : ""}
        onChange={(event) => setWorkId(event.target.value)}
        aria-describedby={`${id}-effect`}
        className={adminStyles.field}
      >
        <option value="">Choose a work</option>
        {works.map((option) => (
          <option key={option.id} value={option.id}>
            {`${option.title} (${option.slug}) · ${option.published ? "published" : "not published"}${option.cover ? " · has a cover" : ""}`}
          </option>
        ))}
      </select>
      <p id={`${id}-effect`} className="studio-note" data-testid="shared-cover-effect">
        {effect}
      </p>
      <button
        type="submit"
        className={adminStyles.small}
        disabled={pending || !hydrated || !work}
        aria-label={pending ? undefined : `Use as cover: ${filename}`}
      >
        {pending ? "Working…" : "Use as cover"}
      </button>
      <Outcome state={state} />
      {confirmDialog}
    </form>
  );
}

/** Deletes a file that nothing uses, for good. The server checks again before it does. */
export function DeleteMediaForm({ id, filename }: { id: string; filename: string }) {
  const [state, action, pending] = useStudioAction(deleteMedia);
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    question(
      `Delete ${filename}? The file and its copies are removed for good. This cannot be undone.`,
      "Delete the file",
      true,
    ),
  );
  const hydrated = useHydrated();
  return (
    <form action={action} onSubmit={onSubmit}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={adminStyles.danger} disabled={pending || !hydrated}>
        {pending ? "Deleting…" : "Delete this file"}
      </button>
      <Outcome state={state} />
      {confirmDialog}
    </form>
  );
}
