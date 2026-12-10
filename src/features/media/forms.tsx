"use client";

import { useActionState, useId } from "react";
import { adminStyles } from "@/components/admin/styles";
import { useHydrated } from "@/lib/react/use-hydrated";
import { saveAltText, setPdfDownload, setWorkMedia, type MediaActionState } from "./actions";

/* Small forms of the media panel. Outcomes are announced; the server re-checks everything. */

function Outcome({ state }: { state: MediaActionState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm font-medium text-danger">
        {state.error}
      </p>
    );
  }
  return (
    <p role="status" className="text-sm text-ink-muted">
      {state.done ?? ""}
    </p>
  );
}

/** Alternative text in Nepali and English (each field keeps its own `lang`). */
export function AltTextForm({ id, altNe, altEn }: { id: string; altNe: string; altEn: string }) {
  const [state, action, pending] = useActionState(saveAltText, {});
  const hydrated = useHydrated();
  const ne = useId();
  const en = useId();
  return (
    <form action={action} className="space-y-2">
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

/**
 * Sets this file as a work's cover or PDF, or clears it. On a published work the change is
 * public at once, so the button asks first.
 */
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
  const [state, action, pending] = useActionState(setPdfDownload, {});
  const hydrated = useHydrated();
  return (
    <form
      action={action}
      className="inline-flex flex-col gap-1"
      onSubmit={(event) => {
        if (
          published &&
          !window.confirm("This work is published: readers will see the change at once. Continue?")
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="workId" value={workId} />
      <input type="hidden" name="allowed" value={allowed ? "false" : "true"} />
      <p className="text-sm text-ink-muted" data-testid="pdf-download-state">
        {allowed ? "Readers may download this PDF." : "Readers cannot download this PDF."}
      </p>
      <button type="submit" className={adminStyles.small} disabled={pending || !hydrated}>
        {pending ? "Working…" : allowed ? "Turn off PDF downloads" : "Allow PDF downloads"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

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
  const [state, action, pending] = useActionState(setWorkMedia, {});
  const hydrated = useHydrated();
  return (
    <form
      action={action}
      className="inline-flex flex-col gap-1"
      onSubmit={(event) => {
        if (
          published &&
          !window.confirm("This work is published: readers will see the change at once. Continue?")
        ) {
          event.preventDefault();
        }
      }}
    >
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
    </form>
  );
}
