"use client";

import { startTransition, useId, useRef, useState, type FormEvent } from "react";
import { Pictures, usePictures, type PictureLabels } from "@/features/support/Pictures";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { useFormAction } from "@/lib/react/use-form-action";
import { FormMessage, SubmitButton, useCorrection } from "./fields";

/** The answer to one message; `answer` names one of the caller's sentences. */
export type WriteState = { ok?: boolean; answer?: string; body?: string };
export type WriteLabels = {
  body: string;
  hint: string;
  submit: string;
  submitting: string;
  answers: Record<string, string>;
  signIn: string;
  connection: ConnectionLabels;
  pictures?: PictureLabels;
};

/**
 * One message to the author: an appeal, or an answer in a request for help. What was typed and the
 * chosen pictures stay until the message has arrived, also when the sign-in has ended meanwhile
 * (then a new tab signs in again) or there is no connection. Works without script too.
 */
export function WriteForm({
  action,
  hidden,
  labels,
  max,
  signInHref,
  given,
  room,
  testId,
}: {
  action: (previous: WriteState, data: FormData) => Promise<WriteState>;
  hidden: Record<string, string>;
  labels: WriteLabels;
  max: number;
  signInHref?: string;
  /** The answer to a message sent without the page's script (same-request.ts). */
  given?: WriteState | undefined;
  /** How many more pictures the conversation takes. */
  room?: number;
  testId: string;
}) {
  const form = useFormAction<WriteState>(action, { answer: "failed" });
  const element = useRef<HTMLFormElement>(null);
  const id = useId();
  const pictures = usePictures(room);
  const [entered, setEntered] = useState<string | null>(null);
  const state = form.state.answer ? form.state : (given ?? form.state);
  useCorrection(element, state, state.answer === "invalid");
  // Arrived: the next message starts empty.
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.ok) {
      setEntered("");
      pictures.clear();
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    setEntered(String(new FormData(event.currentTarget).get("body") ?? ""));
    if (!form.hydrated || !labels.pictures) return form.onSubmit(event);
    event.preventDefault();
    if (form.pending || !form.online() || pictures.hold(event.currentTarget)) return;
    const data = new FormData(event.currentTarget);
    pictures.append(data);
    startTransition(() => form.action(data));
  };
  return (
    <form
      ref={element}
      action={form.action}
      onSubmit={submit}
      className="account-form write-form"
      aria-describedby={`${id}-status`}
      data-ready={form.hydrated ? "" : undefined}
      data-testid={testId}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="field">
        <label htmlFor={`${id}-body`}>{labels.body}</label>
        <div className="field-box">
          <textarea
            key={seen === state && state.ok ? "sent" : "typed"}
            id={`${id}-body`}
            name="body"
            rows={5}
            required
            maxLength={max}
            defaultValue={entered ?? state.body ?? ""}
            aria-invalid={state.answer === "invalid" || undefined}
            aria-describedby={`${id}-hint`}
          />
        </div>
        <div id={`${id}-hint`} className="field-hint">
          {labels.hint}
        </div>
      </div>
      {labels.pictures && (room ?? 1) > 0 ? (
        <Pictures
          pictures={pictures}
          labels={labels.pictures}
          invalid={state.answer === "pictures"}
        />
      ) : null}
      <FormMessage
        id={`${id}-status`}
        testId={`${testId}-message`}
        labels={labels}
        said={{
          message: state.answer && !form.pending ? labels.answers[state.answer] : undefined,
          ok: state.ok,
          connection: form.connection,
        }}
      />
      {state.answer === "signIn" && signInHref && !form.pending ? (
        // A new tab: this page keeps the words.
        <a href={signInHref} target="_blank" rel="noopener" className="text-link">
          {labels.signIn}
        </a>
      ) : null}
      <SubmitButton
        pending={form.pending || pictures.held}
        label={labels.submit}
        pendingLabel={labels.submitting}
        className="button-wide"
      />
    </form>
  );
}
