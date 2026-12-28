"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Field, FormMessage, SubmitButton, useCorrection } from "@/features/reader-auth/fields";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { useFormAction } from "@/lib/react/use-form-action";
import { LIMITS } from "../contact/limits";
import { sendHelpRequest } from "./actions";
import {
  REFERENCE_MAX,
  REFERENCES,
  type HelpAnswer,
  type HelpField,
  type HelpState,
  type HelpValues,
  type Topic,
} from "./topics";

export type HelpLabels = {
  reason: string;
  reasons: { value: string; label: string }[];
  original: string;
  originalHint: string;
  page: string;
  pageHint: string;
  email: string;
  emailHint: string;
  message: string;
  messageHint: string;
  website: string;
  submit: string;
  submitting: string;
  sentTitle: string;
  another: string;
  answers: Record<HelpAnswer, string>;
  connection: ConnectionLabels;
};

const FAILED: HelpState = { answer: "failed" };

/**
 * One request for help, made of the account forms' parts and working like the contact form: before
 * hydration and without JavaScript too, with everything typed kept in this page only until the
 * request was accepted. `available: false`: shown but not to be filled in, so nobody writes a
 * request that has nowhere to go.
 */
export function HelpForm({
  locale,
  topic,
  reason,
  given,
  available,
  labels,
  notice,
}: {
  locale: string;
  topic: Topic;
  /** The first choice, for example from a notice about the account. */
  reason: string;
  given?: HelpState | undefined;
  available: boolean;
  labels: HelpLabels;
  /** Who gets the request, with the link to the privacy policy. */
  notice: ReactNode;
}) {
  const form = useFormAction<HelpState>(sendHelpRequest, FAILED);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const [entered, setEntered] = useState<{ values: HelpValues; attempt: number } | null>(null);
  // The answer the reader went on from, to write another request.
  const [left, setLeft] = useState<HelpState | null>(null);
  const answered = form.state.answer ? form.state : (given ?? form.state);
  const state = answered === left ? {} : answered;
  const sent = state.answer === "sent";
  const values = entered?.values ?? state.values ?? {};
  const wrong = (name: HelpField) => state.fields?.includes(name);
  const { original, page } = REFERENCES[topic];
  useCorrection(formRef, state, state.answer === "invalid");

  useEffect(() => {
    // The form it replaces is gone: the focus goes to the answer.
    if (sent && form.hydrated) doneRef.current?.focus();
  }, [sent, form.hydrated]);

  if (sent) {
    return (
      <div className="contact-sent" role="status" data-testid="help-sent">
        <h2 ref={doneRef} tabIndex={-1}>
          {labels.sentTitle}
        </h2>
        <p>{labels.answers.sent}</p>
        <a
          href={`/${locale}/help/${topic}`}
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
        const data = new FormData(event.currentTarget);
        const text = (name: HelpField) => String(data.get(name) ?? "");
        setEntered((last) => ({
          values: {
            reason: text("reason"),
            original: text("original"),
            page: text("page"),
            email: text("email"),
            message: text("message"),
          },
          attempt: (last?.attempt ?? 0) + 1,
        }));
        form.onSubmit(event);
      }}
      className="account-form contact-form help-form"
      aria-describedby={`${id}-status`}
      data-ready={form.hydrated ? "" : undefined}
      data-testid="help-form"
    >
      <fieldset disabled={!available}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="topic" value={topic} />
        <div className="field">
          <label htmlFor={`${id}-reason`}>{labels.reason}</label>
          <div className="field-box field-select">
            {/* A new one after each attempt: a form's reset puts a select back to its first line. */}
            <select
              key={entered?.attempt ?? 0}
              id={`${id}-reason`}
              name="reason"
              defaultValue={values.reason ?? reason}
              aria-invalid={wrong("reason") || undefined}
            >
              {labels.reasons.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {original !== undefined ? (
          <Field
            label={labels.original}
            hint={labels.originalHint}
            name="original"
            required={original}
            maxLength={REFERENCE_MAX}
            defaultValue={values.original}
            invalid={wrong("original")}
          />
        ) : null}
        {page !== undefined ? (
          <Field
            label={labels.page}
            hint={labels.pageHint}
            name="page"
            required={page}
            maxLength={REFERENCE_MAX}
            defaultValue={values.page}
            invalid={wrong("page")}
          />
        ) : null}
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
          <label htmlFor={`${id}-message`}>{labels.message}</label>
          <div className="field-box">
            <textarea
              id={`${id}-message`}
              name="message"
              rows={5}
              required
              maxLength={LIMITS.message}
              defaultValue={values.message}
              aria-invalid={wrong("message") || undefined}
              aria-describedby={`${id}-message-hint`}
            />
          </div>
          <div id={`${id}-message-hint`} className="field-hint">
            {labels.messageHint}
          </div>
        </div>
        {/* Hidden from people; scripts that fill every field fill it. */}
        <div aria-hidden="true" className="honeypot">
          <label>
            {labels.website}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>
        {notice}
        <FormMessage
          id={`${id}-status`}
          testId="help-message"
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
          disabled={!available}
        />
      </fieldset>
    </form>
  );
}
