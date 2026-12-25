"use client";

import Link from "next/link";
import { question } from "@/components/admin/question";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { adminStyles } from "@/components/admin/styles";
import { useHydrated } from "@/lib/react/use-hydrated";
import type { ActionState } from "./actions";
import { canMove, focusAfterMove, moveMessage, type Control, type Direction } from "./reorder";

/*
 * An ordered list whose items move with ↑ / ↓ (chapters of a work, works of a collection).
 *
 * - Every row has the same layout: the title wraps in its own column and the controls keep a
 *   fixed size and place (beside the title on wide screens, beneath it on narrow ones).
 * - One message area below the list reports only the latest result (status, or alert for an
 *   error); it sits below the rows, so a message never moves a control.
 * - One request at a time: while a request runs, further presses are ignored. The controls
 *   are never disabled, so keyboard focus is never dropped.
 * - The displayed order is always the saved order (no optimistic update): after a move the
 *   page is refreshed from the database, and after a failure it is refreshed too.
 * - Focus stays on the arrow that was pressed, on the same item in its new place (or on the
 *   opposite arrow once the item reaches an end). An unavailable move (↑ on the first row, ↓ on
 *   the last) stays visible and focusable but is marked aria-disabled and does nothing.
 */

type Action = (state: ActionState, formData: FormData) => Promise<ActionState | undefined>;

export type ReorderItem = {
  id: string;
  title: string;
  lang?: string | undefined;
  href: string;
  details?: ReactNode;
};

/** A per-row action beside the arrows (Trash, Remove). `{title}` is replaced in its labels. */
export type RowAction = {
  action: Action;
  label: string;
  ariaLabel: string;
  confirm?: { text: string; label: string };
};

type Message = { kind: "status" | "error"; text: string } | null;
type FocusRequest = { id: string | null; control: Control; expectIndex?: number };

const FAILED = "The change could not be made. Nothing was changed; try again.";

export function ReorderList({
  items,
  move,
  fields,
  itemField,
  rowAction,
  label,
  emptyText,
  listTestId,
  rowTestId,
  messageTestId = "reorder-message",
}: {
  items: ReorderItem[];
  move: Action;
  fields: Record<string, string>;
  itemField: string;
  rowAction?: RowAction;
  label: string;
  emptyText: string;
  listTestId: string;
  rowTestId: string;
  /** Test id of the message area (unique when a page has more than one list). */
  messageTestId?: string;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<Message>(null);
  const busy = useRef(false);
  const focusRequest = useRef<FocusRequest | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const messageRef = useRef<HTMLDivElement>(null);
  const total = items.length;
  const { confirm, confirmDialog } = useConfirm();

  // Reload the saved order. Inside the transition, so focus is restored only after it arrives.
  const resync = () => startTransition(() => router.refresh());

  // Restore focus once the request has finished and (after a move) the saved order has arrived.
  useEffect(() => {
    const request = focusRequest.current;
    if (!request || isPending) return;
    if (request.expectIndex !== undefined && items[request.expectIndex]?.id !== request.id) {
      return; // the refreshed order has not been rendered yet
    }
    focusRequest.current = null;
    const target = request.id
      ? listRef.current?.querySelector<HTMLElement>(
          `[data-item="${CSS.escape(request.id)}"][data-control="${request.control}"]`,
        )
      : null;
    (target ?? messageRef.current)?.focus();
  }, [isPending, items]);

  function formData(item: ReorderItem, direction?: Direction) {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    data.set(itemField, item.id);
    if (direction) data.set("direction", String(direction));
    return data;
  }

  function moveItem(item: ReorderItem, index: number, direction: Direction) {
    if (!hydrated || busy.current) return;
    const control = direction < 0 ? "up" : "down";
    if (!canMove(index, total, direction)) {
      setMessage({
        kind: "status",
        text: moveMessage({
          title: item.title,
          moved: false,
          direction,
          position: index + 1,
          total,
        }),
      });
      return;
    }
    busy.current = true;
    setMessage({ kind: "status", text: `Moving “${item.title}”…` });
    startTransition(async () => {
      try {
        const result = await move({}, formData(item, direction));
        if (!result || result.error) {
          setMessage({ kind: "error", text: result?.error ?? FAILED });
          focusRequest.current = { id: item.id, control };
          resync();
          return;
        }
        const moved = result.moved === true;
        const to = moved ? index + direction : index;
        setMessage({
          kind: "status",
          text: moveMessage({ title: item.title, moved, direction, position: to + 1, total }),
        });
        focusRequest.current = moved
          ? { id: item.id, control: focusAfterMove(to, total, direction), expectIndex: to }
          : { id: item.id, control };
        if (!moved) resync();
      } catch {
        setMessage({ kind: "error", text: FAILED });
        focusRequest.current = { id: item.id, control };
        resync();
      } finally {
        busy.current = false;
      }
    });
  }

  async function runRowAction(item: ReorderItem, index: number) {
    if (!rowAction || !hydrated || busy.current) return;
    if (rowAction.confirm) {
      busy.current = true;
      const agreed = await confirm(question(rowAction.confirm.text, rowAction.confirm.label, true));
      busy.current = false;
      if (!agreed) return;
    }
    busy.current = true;
    setMessage({ kind: "status", text: "Working…" });
    startTransition(async () => {
      try {
        const result = await rowAction.action({}, formData(item));
        if (!result) return; // the action navigated away (Trash opens the work page)
        if (result.error) {
          setMessage({ kind: "error", text: result.error });
          focusRequest.current = { id: item.id, control: "action" };
          resync();
          return;
        }
        setMessage({ kind: "status", text: result.done ?? "Done." });
        const next = items[index + 1] ?? items[index - 1];
        focusRequest.current = { id: next ? next.id : null, control: "action" };
      } catch {
        setMessage({ kind: "error", text: FAILED });
        focusRequest.current = { id: item.id, control: "action" };
        resync();
      } finally {
        busy.current = false;
      }
    });
  }

  const withTitle = (text: string, title: string) => text.replaceAll("{title}", title);

  return (
    <div className="space-y-2">
      {total === 0 ? (
        <p className="text-sm text-ink-muted">{emptyText}</p>
      ) : (
        <ol
          ref={listRef}
          aria-label={label}
          aria-busy={isPending || undefined}
          data-ready={hydrated ? "" : undefined}
          data-testid={listTestId}
          className="divide-y divide-parchment text-sm"
        >
          {items.map((item, index) => {
            const upOk = canMove(index, total, -1);
            const downOk = canMove(index, total, 1);
            return (
              <li
                key={item.id}
                data-testid={rowTestId}
                className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-4"
              >
                <div className="min-w-0 [overflow-wrap:anywhere]" data-testid="reorder-title">
                  <span className="text-ink-muted">{index + 1}. </span>
                  <Link
                    href={item.href}
                    lang={item.lang}
                    className="text-base underline underline-offset-4"
                  >
                    {item.title}
                  </Link>
                  {item.details ? <span className="text-ink-muted"> · {item.details}</span> : null}
                </div>
                <div className="flex items-center gap-2" data-testid="reorder-controls">
                  <button
                    type="button"
                    data-item={item.id}
                    data-control="up"
                    aria-label={`Move “${item.title}” up`}
                    aria-disabled={!hydrated || !upOk ? true : undefined}
                    className={adminStyles.reorder}
                    onClick={() => moveItem(item, index, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    data-item={item.id}
                    data-control="down"
                    aria-label={`Move “${item.title}” down`}
                    aria-disabled={!hydrated || !downOk ? true : undefined}
                    className={adminStyles.reorder}
                    onClick={() => moveItem(item, index, 1)}
                  >
                    ↓
                  </button>
                  {rowAction ? (
                    <button
                      type="button"
                      data-item={item.id}
                      data-control="action"
                      aria-label={withTitle(rowAction.ariaLabel, item.title)}
                      aria-disabled={!hydrated ? true : undefined}
                      className={adminStyles.rowAction}
                      onClick={() => void runRowAction(item, index)}
                    >
                      {rowAction.label}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {confirmDialog}
      <div ref={messageRef} tabIndex={-1} data-testid={messageTestId} className="min-h-6">
        <p role="status" className="text-sm text-ink-muted">
          {message?.kind === "status" ? message.text : ""}
        </p>
        <p role="alert" className="text-sm font-medium text-danger">
          {message?.kind === "error" ? message.text : ""}
        </p>
      </div>
    </div>
  );
}
