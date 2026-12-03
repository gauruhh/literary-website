"use client";

import { useEffect, useRef } from "react";
import { primaryClass, secondaryClass } from "./EditorPanels";
import { describeRisks, type PasteRisk } from "./paste-formatting";

export type PasteChoice = "verse" | "prose" | "cancel";

/**
 * Asked when a paste outside Verse could lose formatting (OI-27). A native modal <dialog>:
 * focus stays inside, Escape cancels, and nothing in the document changes until the author
 * chooses. The first choice keeps the text exactly.
 */
export function PasteFormattingDialog({
  risks,
  lines,
  error,
  onChoose,
}: {
  risks: PasteRisk[];
  lines: number;
  error: string | null;
  onChoose: (choice: PasteChoice) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="paste-formatting-heading"
      aria-describedby="paste-formatting-text"
      data-testid="paste-formatting"
      className="m-auto w-[min(36rem,calc(100vw-2rem))] space-y-4 rounded border-2 border-ink bg-paper p-5 text-ink backdrop:bg-ink/40"
      onCancel={(event) => {
        event.preventDefault(); // Escape: close through the same path as the Cancel button
        onChoose("cancel");
      }}
    >
      <h2 id="paste-formatting-heading" className="font-display text-xl">
        Keep the formatting of this text?
      </h2>
      <div id="paste-formatting-text" className="space-y-2">
        <p>
          The text you are pasting has {lines} lines with {describeRisks(risks)}.
        </p>
        <p>
          <strong>Keep the formatting</strong> pastes it into a Verse block exactly as copied: every
          space, tab, line break and blank line.
        </p>
        <p>
          <strong>Paste as prose</strong> turns each line into a paragraph. Blank lines between
          lines are removed and, if the text was copied from a formatted page, spaces and tabs may
          be collapsed.
        </p>
        <p>Nothing has been pasted yet. Undo (Ctrl+Z) reverses either choice.</p>
      </div>
      {error ? (
        <p role="alert" className="text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" autoFocus className={primaryClass} onClick={() => onChoose("verse")}>
          Keep the formatting (Verse)
        </button>
        <button type="button" className={secondaryClass} onClick={() => onChoose("prose")}>
          Paste as prose
        </button>
        <button type="button" className={secondaryClass} onClick={() => onChoose("cancel")}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
