"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Field, FormMessage, SubmitButton, useCorrection } from "@/features/reader-auth/fields";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { useFormAction } from "@/lib/react/use-form-action";
import { sendMessage } from "./actions";
import { LIMITS } from "./limits";
import type { ContactAnswer, ContactState } from "./schema";

export type ContactLabels = {
  name: string;
  email: string;
  emailHint: string;
  message: string;
  website: string;
  submit: string;
  submitting: string;
  sentTitle: string;
  another: string;
  answers: Record<ContactAnswer, string>;
  signInLink: string;
  ageLink: string;
  connection: ConnectionLabels;
};

const FAILED: ContactState = { answer: "failed" };

/**
 * The contact form, made of the account forms' parts. It works before hydration and without
 * JavaScript (the answer then brings the typed words back), and keeps them in this page only
 * until the message was accepted, also when the reader's sign-in has ended meanwhile. The name
 * and address are the account's: shown, not asked, and the server takes its own. `available: false`: the form is shown but cannot be filled in,
 * so nobody writes a message that has nowhere to go.
 */
export function ContactForm({
  locale,
  reader,
  given,
  available,
  labels,
}: {
  locale: string;
  reader: { name: string; email: string };
  /** The answer to a message sent without the page's script (same-request.ts). */
  given?: ContactState | undefined;
  available: boolean;
  labels: ContactLabels;
}) {
  const form = useFormAction<ContactState>(sendMessage, FAILED);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const statusId = useId();
  const messageId = useId();
  const [entered, setEntered] = useState<string | null>(null);
  // The answer the reader went on from, to write another message.
  const [left, setLeft] = useState<ContactState | null>(null);
  const answered = form.state.answer ? form.state : (given ?? form.state);
  const state = answered === left ? {} : answered;
  const sent = state.answer === "sent";
  // As first shown: a redrawn page may no longer know the reader.
  const [first] = useState(reader);
  const { name, email } = state.reader ?? first;
  useCorrection(formRef, state, state.answer === "invalid");

  useEffect(() => {
    // The form it replaces is gone: the focus goes to the answer.
    if (sent && form.hydrated) doneRef.current?.focus();
  }, [sent, form.hydrated]);

  if (sent) {
    return (
      <div className="contact-sent" role="status" data-testid="contact-sent">
        <h2 ref={doneRef} tabIndex={-1}>
          {labels.sentTitle}
        </h2>
        <p>{labels.answers.sent}</p>
        <a
          href={`/${locale}/contact`}
          className="text-link"
          onClick={(event) => {
            if (!form.hydrated || event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            setEntered(null);
            setLeft(answered);
          }}
        >
          {labels.another}
        </a>
      </div>
    );
  }
  return (
    <form
      ref={formRef}
      action={form.action}
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        setEntered(String(new FormData(event.currentTarget).get("message") ?? ""));
        form.onSubmit(event);
      }}
      className="account-form contact-form"
      aria-describedby={statusId}
      data-ready={form.hydrated ? "" : undefined}
      data-testid="contact-form"
    >
      <fieldset disabled={!available}>
        <input type="hidden" name="locale" value={locale} />
        {/* Whose name and address the reader saw; the server compares, and uses its own. */}
        <input type="hidden" name="account" value={email} />
        <Field label={labels.name} readOnly value={name} />
        <Field label={labels.email} hint={labels.emailHint} type="email" readOnly value={email} />
        <div className="field">
          <label htmlFor={messageId}>{labels.message}</label>
          <div className="field-box">
            <textarea
              id={messageId}
              name="message"
              rows={8}
              required
              maxLength={LIMITS.message}
              defaultValue={entered ?? state.message ?? ""}
              aria-invalid={state.answer === "invalid" || undefined}
            />
          </div>
        </div>
        {/* Hidden from people; scripts that fill every field fill it. */}
        <div aria-hidden="true" className="honeypot">
          <label>
            {labels.website}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>
        <FormMessage
          id={statusId}
          testId="contact-message"
          labels={labels}
          said={{
            message: state.answer && !form.pending ? labels.answers[state.answer] : undefined,
            connection: form.connection,
          }}
        />
        {(state.answer === "signIn" || state.answer === "age") && !form.pending ? (
          // A new tab: this page keeps the words.
          <a
            href={
              state.answer === "age"
                ? `/${locale}/account/terms`
                : `/${locale}/account/sign-in?next=${encodeURIComponent(`/${locale}/contact`)}`
            }
            target="_blank"
            rel="noopener"
            className="text-link"
            data-testid="contact-sign-in"
          >
            {state.answer === "age" ? labels.ageLink : labels.signInLink}
          </a>
        ) : null}
        <SubmitButton
          pending={form.pending}
          label={labels.submit}
          pendingLabel={labels.submitting}
          className="button-wide"
          disabled={!available}
        />
      </fieldset>
    </form>
  );
}
