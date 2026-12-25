"use client";

import { useActionState, useEffect, useId, useRef, useState, type Ref } from "react";
import { Glyph } from "@/components/ui/Glyph";
import { mail } from "@/components/ui/icon-paths";
import { useHydrated } from "@/lib/react/use-hydrated";
import {
  requestPasswordReset,
  setNewPassword,
  signIn,
  signUp,
  type AccountFormState,
} from "./actions";
import type { AccountMessageKey } from "./schema";

/*
 * Reader account forms (Phase 5 C1). Plain forms posting to Server Actions, so they work
 * before hydration and without JavaScript; `data-ready` marks hydration for the E2E tests.
 * Strings come as props (client islands never load the message catalogue, OI-02).
 */

export type AccountFormLabels = {
  email: string;
  password: string;
  newPassword: string;
  confirmPassword: string;
  displayName: string;
  displayNameHint: string;
  passwordHint: string;
  website: string;
  submit: string;
  submitting: string;
  messages: Record<AccountMessageKey, string>;
};

export type SignUpLabels = AccountFormLabels & {
  enteredEmail: string;
  checkSpam: string;
  differentEmail: string;
};

const input =
  "mt-1 block w-full rounded border border-parchment bg-paper px-3 py-2 text-ink " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text";
const button =
  "inline-flex min-h-11 items-center justify-center rounded bg-ink px-5 py-2 font-medium " +
  "text-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "focus-visible:outline-sepia-text disabled:opacity-60";

function Status({
  id,
  state,
  labels,
}: {
  id: string;
  state: AccountFormState;
  labels: AccountFormLabels;
}) {
  // Always rendered so screen readers announce the message when it appears.
  return (
    <p
      id={id}
      role={state.ok ? "status" : "alert"}
      data-testid="account-message"
      className={`min-h-6 text-sm font-medium ${state.ok ? "text-ink" : "text-danger"}`}
    >
      {state.message ? labels.messages[state.message] : null}
    </p>
  );
}

/** Hidden from people (and from the accessibility tree); scripts that fill every field fill it. */
function Honeypot({ label }: { label: string }) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label>
        {label}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}

function EmailField({
  label,
  defaultValue,
  inputRef,
}: {
  label: string;
  defaultValue?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        className={input}
        ref={inputRef}
        type="email"
        name="email"
        autoComplete="email"
        defaultValue={defaultValue}
        required
        maxLength={254}
        spellCheck={false}
      />
    </label>
  );
}

function NewPasswordField({
  name,
  label,
  hintId,
}: {
  name: string;
  label: string;
  hintId?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        className={input}
        type="password"
        name={name}
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={256}
        aria-describedby={hintId}
      />
    </label>
  );
}

/** What the reader typed, kept in this form only (never sent back, stored or put in an address). */
type Entered = { displayName: string; email: string };

export function SignUpForm({
  locale,
  next,
  labels,
}: {
  locale: string;
  /** The reading page to return to after confirming (checked again on the server). */
  next?: string | undefined;
  labels: SignUpLabels;
}) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(signUp, {});
  const [entered, setEntered] = useState<Entered>({ displayName: "", email: "" });
  // AUTH-03: the answer the reader went back from; the next answer is a new one.
  const [left, setLeft] = useState<AccountFormState | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const hydrated = useHydrated();
  const statusId = useId();
  const nameHint = useId();
  const passwordHint = useId();

  useEffect(() => {
    if (left) emailRef.current?.focus();
  }, [left]);

  if (state.ok && state !== left) {
    return (
      <SignUpSent
        email={entered.email}
        message={state.message ? labels.messages[state.message] : ""}
        labels={labels}
        back={withReturnAddress(`/${locale}/account/sign-up`, next)}
        onBack={() => setLeft(state)}
      />
    );
  }
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        setEntered({
          displayName: String(data.get("displayName") ?? ""),
          email: String(data.get("email") ?? ""),
        });
      }}
      className="relative space-y-4"
      aria-describedby={statusId}
      data-ready={hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <label className="block">
        <span className="text-sm font-medium">{labels.displayName}</span>
        <input
          className={input}
          type="text"
          name="displayName"
          autoComplete="nickname"
          required
          maxLength={60}
          defaultValue={entered.displayName}
          aria-describedby={nameHint}
        />
      </label>
      <p id={nameHint} className="text-sm text-ink-muted">
        {labels.displayNameHint}
      </p>
      <EmailField label={labels.email} defaultValue={entered.email} inputRef={emailRef} />
      <NewPasswordField name="password" label={labels.password} hintId={passwordHint} />
      <p id={passwordHint} className="text-sm text-ink-muted">
        {labels.passwordHint}
      </p>
      <Honeypot label={labels.website} />
      <Status id={statusId} state={state === left ? {} : state} labels={labels} />
      <button type="submit" className={button} disabled={pending} aria-busy={pending}>
        {pending ? labels.submitting : labels.submit}
      </button>
    </form>
  );
}

const withReturnAddress = (href: string, next: string | undefined) =>
  next ? `${href}?next=${encodeURIComponent(next)}` : href;

/**
 * The answer after registering (AUTH-03): the same words for every address, new or already used,
 * with the address this reader typed and a way to correct it. Focus moves here, because the form
 * it replaces is gone. The correction is also a plain link, so it opens in a new tab like any other.
 */
function SignUpSent({
  email,
  message,
  labels,
  back,
  onBack,
}: {
  email: string;
  message: string;
  labels: SignUpLabels;
  back: string;
  onBack: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const textId = useId();
  useEffect(() => panel.current?.focus(), []);
  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-labelledby={textId}
      className="access-box"
      data-testid="sign-up-sent"
    >
      <Glyph d={mail} className="access-box-icon" />
      <p id={textId} role="status" className="font-medium" data-testid="account-message">
        {message}
      </p>
      {email ? (
        <p className="access-box-address" data-testid="entered-email">
          {labels.enteredEmail} <strong>{email}</strong>
        </p>
      ) : null}
      <p className="text-sm text-ink-muted">{labels.checkSpam}</p>
      <a
        href={back}
        className="button button-quiet"
        data-testid="different-email"
        onClick={(event) => {
          // A new tab or window still gets the plain link.
          if (event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          onBack();
        }}
      >
        {labels.differentEmail}
      </a>
    </section>
  );
}

export function SignInForm({
  locale,
  next,
  labels,
}: {
  locale: string;
  next?: string | undefined;
  labels: AccountFormLabels;
}) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(signIn, {});
  const hydrated = useHydrated();
  const statusId = useId();

  return (
    <form
      action={action}
      className="space-y-4"
      aria-describedby={statusId}
      data-ready={hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <label className="block">
        <span className="text-sm font-medium">{labels.email}</span>
        <input
          className={input}
          type="email"
          name="email"
          autoComplete="username"
          required
          maxLength={254}
          spellCheck={false}
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">{labels.password}</span>
        <input
          className={input}
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={256}
        />
      </label>
      <Status id={statusId} state={state} labels={labels} />
      <button type="submit" className={button} disabled={pending}>
        {pending ? labels.submitting : labels.submit}
      </button>
    </form>
  );
}

export function ForgotPasswordForm({
  locale,
  labels,
}: {
  locale: string;
  labels: AccountFormLabels;
}) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(
    requestPasswordReset,
    {},
  );
  const hydrated = useHydrated();
  const statusId = useId();

  if (state.ok) return <Status id={statusId} state={state} labels={labels} />;
  return (
    <form
      action={action}
      className="relative space-y-4"
      aria-describedby={statusId}
      data-ready={hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      <EmailField label={labels.email} />
      <Honeypot label={labels.website} />
      <Status id={statusId} state={state} labels={labels} />
      <button type="submit" className={button} disabled={pending}>
        {pending ? labels.submitting : labels.submit}
      </button>
    </form>
  );
}

export function NewPasswordForm({ locale, labels }: { locale: string; labels: AccountFormLabels }) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(setNewPassword, {});
  const hydrated = useHydrated();
  const statusId = useId();
  const passwordHint = useId();

  return (
    <form
      action={action}
      className="space-y-4"
      aria-describedby={statusId}
      data-ready={hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      <NewPasswordField name="password" label={labels.newPassword} hintId={passwordHint} />
      <p id={passwordHint} className="text-sm text-ink-muted">
        {labels.passwordHint}
      </p>
      <NewPasswordField name="confirm" label={labels.confirmPassword} />
      <Status id={statusId} state={state} labels={labels} />
      <button type="submit" className={button} disabled={pending}>
        {pending ? labels.submitting : labels.submit}
      </button>
    </form>
  );
}
