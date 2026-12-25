"use client";

import { useEffect, useId, useState } from "react";
import { adminStyles } from "@/components/admin/styles";
import { question } from "@/components/admin/question";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  listRevisions,
  previewRevision,
  type RevisionPreview,
  type RevisionSummary,
} from "@/features/works/actions";
import { REVISION_REASON_LABELS } from "@/features/works/schema";
import { studioDate, studioDateTime, studioTime } from "@/lib/studio-dates";
import { Glyph } from "@/components/ui/Glyph";
import { check, cloud, warning } from "@/components/ui/icon-paths";
import type { AutosaveState } from "./autosave";
import { recoveryExpiresAt } from "./recovery-retention";

/* Status bar, conflict and recovery banners, and the revision history (Phase 3 M3). */

const numberFormat = new Intl.NumberFormat("en-GB");

export const buttonClass = adminStyles.small;
export const primaryClass = adminStyles.primary;
export const secondaryClass = adminStyles.secondary;

export function statusText(state: AutosaveState): string {
  switch (state.kind) {
    case "idle":
      return state.savedAt ? `Saved at ${studioTime(state.savedAt)}` : "No changes yet";
    case "dirty":
      return "Unsaved changes";
    case "saving":
      return "Saving…";
    case "saved":
      return `Saved at ${studioTime(state.savedAt)}`;
    case "offline":
      return "Offline: your changes are kept on this device and will be saved when the connection returns";
    case "conflict":
      return "Conflict: this draft was changed in another window";
    case "error":
      return `Save failed: ${state.message}`;
  }
}

export function StatusBar({
  statusId,
  words,
  state,
  recoveryNote,
  canSave,
  onSave,
  onRetry,
  historyOpen,
  onToggleHistory,
}: {
  statusId: string;
  words: number;
  state: AutosaveState;
  recoveryNote: string | null;
  canSave: boolean;
  onSave: () => void;
  onRetry: () => void;
  historyOpen: boolean;
  onToggleHistory: () => void;
}) {
  const problem = state.kind === "error" || state.kind === "conflict";
  const saved = state.kind === "saved" || (state.kind === "idle" && state.savedAt !== null);
  return (
    <div className="editor-status">
      <div id={statusId} className="editor-state">
        <p data-tone={problem ? "problem" : state.kind === "offline" ? "offline" : undefined}>
          <Glyph
            d={problem || state.kind === "offline" ? warning : saved ? check : cloud}
            className="site-icon"
          />
          <span role="status" data-testid="save-status" data-state={state.kind}>
            {statusText(state)}
          </span>
        </p>
        <p data-testid="word-count">
          {numberFormat.format(words)} {words === 1 ? "word" : "words"}
        </p>
        {recoveryNote ? <p>{recoveryNote}</p> : null}
      </div>
      <div className="studio-actions">
        {state.kind === "error" || state.kind === "offline" ? (
          <button type="button" className="button button-quiet" onClick={onRetry}>
            Retry now
          </button>
        ) : null}
        <button
          type="button"
          className="button button-quiet"
          aria-expanded={historyOpen}
          onClick={onToggleHistory}
        >
          History
        </button>
        <button type="button" className="button" onClick={onSave} disabled={!canSave}>
          Save
        </button>
      </div>
    </div>
  );
}

export function ConflictBanner({
  serverSavedAt,
  busy,
  error,
  onKeepMine,
  onUseSaved,
}: {
  serverSavedAt: string;
  busy: boolean;
  error: string | null;
  onKeepMine: () => void;
  onUseSaved: () => void;
}) {
  return (
    <section
      role="alert"
      aria-labelledby="conflict-heading"
      data-testid="conflict"
      className="studio-notice editor-notice"
      data-tone="problem"
    >
      <h2 id="conflict-heading" className="font-semibold text-danger">
        This draft was changed somewhere else
      </h2>
      <p>
        Another window or device saved this draft at {studioTime(serverSavedAt)}. The text in this
        window has not been saved yet. Choose which version to keep; the other one is kept in the
        history, so nothing is lost.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryClass} disabled={busy} onClick={onKeepMine}>
          Keep the text in this window
        </button>
        <button type="button" className={secondaryClass} disabled={busy} onClick={onUseSaved}>
          Use the saved version
        </button>
      </div>
      {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
    </section>
  );
}

export function RecoveryBanner({
  writtenAt,
  olderBase,
  onRestore,
  onDiscard,
}: {
  writtenAt: number;
  olderBase: boolean;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  return (
    <section
      role="alert"
      aria-labelledby="recovery-heading"
      data-testid="recovery"
      className="studio-notice editor-notice"
    >
      <h2 id="recovery-heading">Unsaved writing was found on this device</h2>
      <p>
        This browser kept text you wrote at {studioDateTime(writtenAt)} that was never saved (for
        example after a crash or a lost connection).
        {olderBase
          ? " The draft has been saved from somewhere else since then; if you restore your text, the saved version is kept in the history."
          : ""}{" "}
        Editing is paused until you choose. If you do neither, it stays on this device until{" "}
        {studioDate(recoveryExpiresAt(writtenAt))} and is then deleted.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryClass} onClick={onRestore}>
          Restore unsaved writing
        </button>
        <button type="button" className={secondaryClass} onClick={onDiscard}>
          Discard it
        </button>
      </div>
    </section>
  );
}

export function HistoryPanel({
  workId,
  sectionId,
  textLang,
  refreshKey,
  restoreBlockedReason,
  onRestore,
  onClose,
}: {
  workId: string;
  sectionId?: string;
  textLang: string | undefined;
  refreshKey: number;
  restoreBlockedReason: string | null;
  onRestore: (revision: RevisionSummary) => Promise<string | null>;
  onClose: () => void;
}) {
  const [revisions, setRevisions] = useState<RevisionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<(RevisionPreview & { id: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const { confirm, confirmDialog } = useConfirm();
  const headingId = useId();

  useEffect(() => {
    let cancelled = false;
    listRevisions(workId, sectionId)
      .catch(() => ({ error: "The history could not be loaded." }))
      .then((result) => {
        if (cancelled) return;
        if ("error" in result) setError(result.error);
        else {
          setError(null);
          setRevisions(result);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [workId, sectionId, refreshKey]);

  async function showPreview(id: string) {
    setBusy(true);
    const result = await previewRevision({ workId, sectionId, revisionId: id }).catch(() => ({
      error: "The version could not be loaded.",
    }));
    setBusy(false);
    if ("error" in result) setError(result.error);
    else setPreview({ ...result, id });
  }

  async function restore(revision: RevisionSummary) {
    const when = studioDateTime(revision.createdAt);
    if (
      !(await confirm(
        question(
          `Restore the version from ${when}? Your current draft is kept in the history.`,
          "Restore this version",
        ),
      ))
    ) {
      return;
    }
    setBusy(true);
    setDone("");
    const message = await onRestore(revision);
    setBusy(false);
    setError(message);
    if (message) return;
    setPreview(null);
    setDone(`The version from ${when} is now the draft.`);
  }

  return (
    <section aria-labelledby={headingId} data-testid="history" className="studio-section">
      {confirmDialog}
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId}>History</h2>
        <button type="button" className={buttonClass} onClick={onClose}>
          Close history
        </button>
      </div>
      <p className="text-sm text-ink-muted">
        Saved versions of this draft, newest first. Restoring a version keeps the current draft here
        too, so it can be restored again.
      </p>
      {restoreBlockedReason ? (
        <p className="text-sm text-ink-muted">{restoreBlockedReason}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <p role="status" className="text-sm font-medium">
        {done}
      </p>
      {revisions === null ? (
        <p className="text-sm text-ink-muted">Loading…</p>
      ) : revisions.length === 0 ? (
        <p className="text-sm text-ink-muted">No saved versions yet.</p>
      ) : (
        <ol className="divide-y divide-parchment text-sm">
          {revisions.map((revision) => (
            <li
              key={revision.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <span>
                <span className="font-medium">{studioDateTime(revision.createdAt)}</span>
                {" · "}
                {REVISION_REASON_LABELS[revision.reason] ?? revision.reason}
                {" · "}
                {numberFormat.format(revision.words)} {revision.words === 1 ? "word" : "words"}
              </span>
              <span className="flex gap-1">
                <button
                  type="button"
                  className={buttonClass}
                  disabled={busy}
                  onClick={() => void showPreview(revision.id)}
                >
                  Preview
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  disabled={busy || restoreBlockedReason !== null}
                  onClick={() => void restore(revision)}
                >
                  Restore
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
      {preview ? (
        <div className="space-y-2 rounded bg-surface p-3" data-testid="revision-preview">
          <p className="text-sm text-ink-muted">
            Preview of {studioDateTime(preview.createdAt)}
            {preview.title ? (
              <>
                {": "}
                <span lang={textLang}>{preview.title}</span>
              </>
            ) : null}
          </p>
          {/* Plain text, exactly as stored: every space and line break is shown. */}
          <pre
            lang={textLang}
            className="max-h-96 overflow-auto font-body text-base whitespace-pre-wrap"
          >
            {preview.text}
          </pre>
          <button type="button" className={buttonClass} onClick={() => setPreview(null)}>
            Close preview
          </button>
        </div>
      ) : null}
    </section>
  );
}
