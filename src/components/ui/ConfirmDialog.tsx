"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

export type ConfirmRequest = {
  title: string;
  /** What happens, in one or two sentences. */
  text?: ReactNode;
  confirm: string;
  cancel: string;
  /** A permanent or public step: the confirming button is outlined in the error colour. */
  danger?: boolean;
};

/**
 * One confirmation box for the whole site (P7-6 C), in place of the browser's own: a native modal
 * <dialog>, so the page behind is inert, Escape cancels and focus returns to where it was. The
 * safe choice comes first and has the focus. Never part of a page's first load: only islands
 * that need a confirmation import it.
 *
 *   const { confirm, confirmDialog } = useConfirm();
 *   if (await confirm({ title, text, confirm: "Remove", cancel: "Keep it" })) …
 *   return <>{confirmDialog} … </>;
 */
export function useConfirm() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const settle = useRef<((answer: boolean) => void) | null>(null);

  const answer = useCallback((value: boolean) => {
    settle.current?.(value);
    settle.current = null;
    setRequest(null);
  }, []);
  const confirm = useCallback(
    (next: ConfirmRequest) =>
      new Promise<boolean>((resolve) => {
        settle.current?.(false); // one question at a time: an unanswered one counts as "no"
        settle.current = resolve;
        setRequest(next);
      }),
    [],
  );
  // Leaving the page is not an agreement.
  useEffect(() => () => settle.current?.(false), []);

  return {
    confirm,
    confirmDialog: request ? <ConfirmBox request={request} onAnswer={answer} /> : null,
  };
}

function ConfirmBox({
  request,
  onAnswer,
}: {
  request: ConfirmRequest;
  onAnswer: (answer: boolean) => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = box.current!;
    const back = document.activeElement;
    if (!dialog.open) dialog.showModal();
    return () => {
      dialog.close();
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, []);
  return (
    <dialog
      ref={box}
      className="confirm-dialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={request.text ? `${id}-text` : undefined}
      data-testid="confirm-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onAnswer(false);
      }}
    >
      <h2 id={`${id}-title`}>{request.title}</h2>
      {request.text ? <div id={`${id}-text`}>{request.text}</div> : null}
      <div className="confirm-actions">
        <button type="button" className="button button-quiet" onClick={() => onAnswer(false)}>
          {request.cancel}
        </button>
        <button
          type="button"
          className={`button ${request.danger ? "button-danger" : ""}`}
          data-testid="confirm-yes"
          onClick={() => onAnswer(true)}
        >
          {request.confirm}
        </button>
      </div>
    </dialog>
  );
}
