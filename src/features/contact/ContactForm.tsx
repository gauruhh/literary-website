"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Field, FormMessage, SubmitButton, useCorrection } from "@/features/reader-auth/fields";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { useFormAction } from "@/lib/react/use-form-action";
import { sendMessage } from "./actions";
import { LIMITS } from "./limits";
import type { ContactAnswer, ContactField, ContactState } from "./schema";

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
  connection: ConnectionLabels;
};

const FAILED: ContactState = { answer: "failed" };
const EMPTY = { name: "", email: "", message: "" };

/**
 * The contact form, made of the account forms' parts. It works before hydration and without
 * JavaScript (the answer then brings the typed words back), and keeps them in this page only
 * until the message was accepted. `available: false`: the form is shown but cannot be filled in,
 * so nobody writes a message that has nowhere to go.
 */
export function ContactForm({
  locale,
  available,
  labels,
}: {
  locale: string;
  available: boolean;
  labels: ContactLabels;
}) {
  const form = useFormAction<ContactState>(sendMessage, FAILED);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const statusId = useId();
  const messageId = useId();
  const [entered, setEntered] = useState<Record<ContactField, string> | null>(null);
  // The answer the reader went on from, to write another message.
  const [left, setLeft] = useState<ContactState | null>(null);
  const state = form.state === left ? {} : form.state;
  const sent = state.answer === "sent";
  const values = entered ?? state.values ?? EMPTY;
  const wrong = (name: ContactField) => state.fields?.includes(name) === true;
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
            setLeft(form.state);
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
        const data = new FormData(event.currentTarget);
        const typed = (name: string) => String(data.get(name) ?? "");
        setEntered({ name: typed("name"), email: typed("email"), message: typed("message") });
        form.onSubmit(event);
      }}
      className="account-form contact-form"
      aria-describedby={statusId}
      data-ready={form.hydrated ? "" : undefined}
      data-testid="contact-form"
    >
      <fieldset disabled={!available}>
        <input type="hidden" name="locale" value={locale} />
        <Field
          label={labels.name}
          name="name"
          autoComplete="name"
          required
          maxLength={LIMITS.name}
          defaultValue={values.name}
          invalid={wrong("name")}
        />
        <Field
          label={labels.email}
          hint={labels.emailHint}
          type="email"
          name="email"
          autoComplete="email"
          required
          maxLength={LIMITS.email}
          spellCheck={false}
          defaultValue={values.email}
          invalid={wrong("email")}
        />
        <div className="field">
          <label htmlFor={messageId}>{labels.message}</label>
          <div className="field-box">
            <textarea
              id={messageId}
              name="message"
              rows={8}
              required
              maxLength={LIMITS.message}
              defaultValue={values.message}
              aria-invalid={wrong("message") || undefined}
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
