"use client";

import { useRef, type FormEvent } from "react";
import { useConfirm, type ConfirmRequest } from "./ConfirmDialog";

/**
 * A form that asks before it is sent: the submission is held, the shared confirmation is shown,
 * and only an agreement sends the same form again (with the same button).
 *
 *   const { onSubmit, confirmDialog } = useConfirmedSubmit(() => ({ title, confirm, cancel }));
 *   return <form action={action} onSubmit={onSubmit}>…{confirmDialog}</form>;
 *
 * `ask` returns null when this submission needs no question.
 */
export function useConfirmedSubmit(ask: () => ConfirmRequest | null) {
  const { confirm, confirmDialog } = useConfirm();
  const agreed = useRef(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (agreed.current) {
      agreed.current = false;
      return;
    }
    const request = ask();
    if (!request) return;
    event.preventDefault();
    const form = event.currentTarget;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    if (!(await confirm(request))) return;
    agreed.current = true;
    form.requestSubmit(button);
  }

  return { onSubmit: (event: FormEvent<HTMLFormElement>) => void onSubmit(event), confirmDialog };
}
