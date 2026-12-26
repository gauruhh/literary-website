"use client";

import { useStudioAction } from "@/components/admin/use-studio-action";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { useConfirmedSubmit } from "@/components/ui/use-confirmed-submit";
import { trashWork, unpublishWork, type ActionState } from "@/features/publishing/actions";
import { useHydrated } from "@/lib/react/use-hydrated";

type Icons = Record<
  "dots" | "eye" | "history" | "download" | "lock" | "archive" | "trash",
  ReactNode
>;

/**
 * Everything that can be done to a work without opening its editor. A native disclosure: Escape
 * and a press elsewhere close it. Unpublishing and moving to Trash ask first and use the same
 * server actions as the work's own page.
 */
export function WorkRowMenu({
  workId,
  title,
  titleId,
  published,
  icons,
}: {
  workId: string;
  title: string;
  /** The element with the work's title: it describes every "More actions" button. */
  titleId: string;
  published: boolean;
  icons: Icons;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const element = menu.current;
      if (element?.open && !element.contains(event.target as Node)) element.open = false;
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return (
    <details
      ref={menu}
      className="row-menu"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !menu.current?.open) return;
        // In a question opened from the menu, Escape answers the question only.
        if ((event.target as Element).closest("dialog")) return;
        menu.current.open = false;
        summary.current?.focus();
      }}
    >
      <summary ref={summary} aria-label="More actions" aria-describedby={titleId}>
        {icons.dots}
      </summary>
      <div className="row-menu-list">
        <Link href={`/admin/works/${workId}/preview`}>
          {icons.eye}
          {published ? "Preview the draft" : "Preview and publish"}
        </Link>
        <Link href={`/admin/works/${workId}#history`}>
          {icons.history}
          Version history
        </Link>
        <Link href={`/admin/works/${workId}#access`}>
          {icons.lock}
          Manage access
        </Link>
        <a href={`/admin/works/${workId}/export`} download>
          {icons.download}
          Export (ZIP)
        </a>
        <MenuAction
          action={unpublishWork}
          fields={{ workId }}
          available={published}
          label="Unpublish"
          icon={icons.archive}
          question={{
            title: "Unpublish this work?",
            text: "Readers will no longer see it, nor its chapters. The text is kept.",
          }}
          onDone={() => summary.current?.focus()}
        />
        <MenuAction
          action={trashWork}
          fields={{ workId }}
          available
          danger
          label="Move to Trash"
          icon={icons.trash}
          question={{
            title: "Move this work to Trash?",
            text: `“${title}” is unpublished at once and can be restored from Trash.`,
          }}
        />
      </div>
    </details>
  );
}

function MenuAction({
  action,
  fields,
  available,
  label,
  icon,
  question,
  danger = false,
  onDone,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  /** False once the action no longer applies; its last message stays. */
  available: boolean;
  label: string;
  icon: ReactNode;
  question: { title: string; text: string };
  danger?: boolean;
  onDone?: () => void;
}) {
  const [state, formAction, pending] = useStudioAction(action);
  const hydrated = useHydrated();
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() => ({
    ...question,
    confirm: label,
    cancel: "Cancel",
    danger,
  }));
  const done = state.done;
  useEffect(() => {
    if (done) onDone?.();
    // Only when a new result arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  return (
    <form action={formAction} onSubmit={onSubmit}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {available ? (
        <button type="submit" data-danger={danger ? "" : undefined} disabled={pending || !hydrated}>
          {icon}
          {pending ? "Working…" : label}
        </button>
      ) : null}
      <p role="status">{state.done ?? ""}</p>
      <p role="alert">{state.error ?? ""}</p>
      {confirmDialog}
    </form>
  );
}
