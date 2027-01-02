"use client";

import {
  startTransition,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Field, FormMessage, SubmitButton, useCorrection } from "@/features/reader-auth/fields";
import type { Category } from "@/features/support/categories";
import { MESSAGE_MAX } from "@/features/support/limits";
import { Pictures, usePictures, type PictureLabels } from "@/features/support/Pictures";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { useFormAction } from "@/lib/react/use-form-action";
import { LIMITS } from "../contact/limits";
import { sendHelpRequest } from "./actions";
import type { HelpAnswer, HelpField, HelpState, HelpValues, Hints } from "./state";

export type HelpLabels = {
  category: string;
  categories: { value: Category; label: string }[];
  hints: Hints;
  email: string;
  emailHint: string;
  message: string;
  messageHint: string;
  website: string;
  submit: string;
  submitting: string;
  sentTitle: string;
  confirmTitle: string;
  sameTitle: string;
  reference: string;
  respond: string;
  mailed: string;
  notMailed: string;
  confirmText: string;
  openRequest: string;
  picturesLost: string;
  another: string;
  signIn: string;
  notices: string;
  answers: Record<Exclude<HelpAnswer, "sent" | "confirm" | "same">, string>;
  pictures: PictureLabels;
  connection: ConnectionLabels;
};

const FAILED: HelpState = { answer: "failed" };

/**
 * One request for help, made of the account forms' parts and working like the contact form: before
 * hydration and without JavaScript too, with everything typed and every chosen picture kept in
 * this page until the request was accepted. `available: false`: shown but not to be filled in, so
 * nobody writes a request that has nowhere to go.
 */
export function HelpForm({
  locale,
  category,
  given,
  available,
  reader,
  labels,
  notice,
}: {
  locale: string;
  /** The first choice, for example from the privacy policy. */
  category: Category;
  given?: HelpState | undefined;
  available: boolean;
  /** Signed in: the answer goes to the account, so no address is asked for. */
  reader: boolean;
  labels: HelpLabels;
  /** Who gets the request, with the link to the privacy policy. */
  notice: ReactNode;
}) {
  const form = useFormAction<HelpState>(sendHelpRequest, FAILED);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const pictures = usePictures();
  const [entered, setEntered] = useState<{ values: HelpValues; attempt: number } | null>(null);
  // The answer the reader went on from, to write another request.
  const [left, setLeft] = useState<HelpState | null>(null);
  const answered = form.state.answer ? form.state : (given ?? form.state);
  const state = answered === left ? {} : answered;
  const { answer } = state;
  const done = answer === "sent" || answer === "confirm" || answer === "same" ? answer : null;
  const values = entered?.values ?? state.values ?? {};
  const [chosen, setChosen] = useState<string>(values.category ?? category);
  const wrong = (name: HelpField) => state.fields?.includes(name);
  useCorrection(formRef, state, answer === "invalid");

  useEffect(() => {
    // The form it replaces is gone: the focus goes to the answer.
    if (done && form.hydrated) doneRef.current?.focus();
  }, [done, form.hydrated]);

  if (done) {
    return (
      <div className="contact-sent help-sent" role="status" data-testid="help-sent">
        <h2 ref={doneRef} tabIndex={-1}>
          {labels[`${done}Title`]}
        </h2>
        {state.reference ? (
          <p className="help-reference">
            {labels.reference} <strong data-testid="help-reference">{state.reference}</strong>
          </p>
        ) : null}
        {done === "confirm" ? <p>{labels.confirmText}</p> : <p>{labels.respond}</p>}
        {done === "sent" && state.reference ? (
          <p data-testid="help-mail">{state.mailed ? labels.mailed : labels.notMailed}</p>
        ) : null}
        {state.picturesLost ? <p>{labels.picturesLost}</p> : null}
        {state.id ? (
          <a href={`/${locale}/account/support/${state.id}`} className="button">
            {labels.openRequest}
          </a>
        ) : null}
        <a
          href={`/${locale}/help`}
          className="scarlet-link"
          onClick={(event) => {
            if (!form.hydrated || event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            setEntered(null);
            setChosen(category);
            pictures.clear();
            setLeft(answered);
          }}
        >
          {labels.another}
        </a>
      </div>
    );
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    const text = (name: HelpField) => String(data.get(name) ?? "");
    setEntered((last) => ({
      values: { category: text("category"), email: text("email"), message: text("message") },
      attempt: (last?.attempt ?? 0) + 1,
    }));
    if (!form.hydrated) return form.onSubmit(event);
    event.preventDefault();
    if (form.pending || !form.online() || pictures.hold(event.currentTarget)) return;
    pictures.append(data);
    startTransition(() => form.action(data));
  };
  const hint = labels.hints[chosen as Category];
  return (
    <form
      ref={formRef}
      action={form.action}
      onSubmit={submit}
      className="account-form contact-form help-form"
      aria-describedby={`${id}-status`}
      data-ready={form.hydrated ? "" : undefined}
      data-testid="help-form"
    >
      <fieldset disabled={!available}>
        <input type="hidden" name="locale" value={locale} />
        {reader ? <input type="hidden" name="reader" value="1" /> : null}
        <div className="field">
          <label htmlFor={`${id}-category`}>{labels.category}</label>
          <div className="field-box field-select">
            {/* A new one after each attempt: a form's reset puts a select back to its first line. */}
            <select
              key={entered?.attempt ?? 0}
              id={`${id}-category`}
              name="category"
              defaultValue={values.category ?? category}
              onChange={(event) => setChosen(event.target.value)}
              aria-invalid={wrong("category") || undefined}
              aria-describedby={`${id}-category-hint`}
            >
              {labels.categories.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div id={`${id}-category-hint`} className="field-hint" role="status">
            {hint ?? ""}
          </div>
        </div>
        {reader ? null : (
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
        )}
        <div className="field">
          <label htmlFor={`${id}-message`}>{labels.message}</label>
          <div className="field-box">
            <textarea
              id={`${id}-message`}
              name="message"
              rows={6}
              required
              maxLength={MESSAGE_MAX}
              defaultValue={values.message}
              aria-invalid={wrong("message") || undefined}
              aria-describedby={`${id}-message-hint`}
            />
          </div>
          <div id={`${id}-message-hint`} className="field-hint">
            {labels.messageHint}
          </div>
        </div>
        <Pictures pictures={pictures} labels={labels.pictures} invalid={answer === "pictures"} />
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
            message:
              answer && !form.pending
                ? labels.answers[answer as keyof HelpLabels["answers"]]
                : undefined,
            connection: form.connection,
          }}
        />
        {answer === "signIn" && !form.pending ? (
          <a
            href={`/${locale}/account/sign-in`}
            target="_blank"
            rel="noopener"
            className="scarlet-link"
          >
            {labels.signIn}
          </a>
        ) : null}
        {answer === "notice" && !form.pending ? (
          <a href={`/${locale}/account/notifications`} className="scarlet-link">
            {labels.notices}
          </a>
        ) : null}
        <SubmitButton
          pending={form.pending || pictures.held}
          label={labels.submit}
          pendingLabel={labels.submitting}
          disabled={!available}
        />
      </fieldset>
    </form>
  );
}
