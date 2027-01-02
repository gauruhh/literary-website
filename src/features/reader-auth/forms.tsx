"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Glyph } from "@/components/ui/Glyph";
import { lock, mail } from "@/components/ui/icon-paths";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { useFormAction } from "@/lib/react/use-form-action";
import {
  requestPasswordReset,
  resendConfirmation,
  setNewPassword,
  signIn,
  signUp,
  type AccountFormState,
} from "./actions";
import {
  Field,
  FormMessage,
  PasswordField,
  PasswordRules,
  SubmitButton,
  useCorrection,
  type PasswordLabels,
} from "./fields";
import { withReturn, type AccountField, type AccountMessageKey } from "./messages";

/*
 * Reader account forms (Phase 5 C1; look and states P7-7 A). Plain forms posting to Server
 * Actions, so they work before hydration and without JavaScript; `data-ready` marks hydration for
 * the E2E tests. Strings come as props (client islands never load the message catalogue, OI-02).
 * What a reader typed, except passwords, stays in its form after a refused or failed attempt; it
 * is kept in this page only, never in an address or in storage.
 */

export type AccountFormLabels = PasswordLabels & {
  email: string;
  password: string;
  newPassword: string;
  confirmPassword: string;
  displayName: string;
  displayNameHint: string;
  passwordRules: readonly string[];
  website: string;
  submit: string;
  submitting: string;
  messages: Record<AccountMessageKey, string>;
  connection: ConnectionLabels;
};

/** The strings of the answer after asking for an email. */
export type EmailSentLabels = AccountFormLabels & {
  enteredEmail: string;
  checkSpam: string;
  differentEmail: string;
  resend: string;
  resendWait: string;
};

export type SignInLabels = AccountFormLabels & { resend: string; resendWait: string };

const FAILED: AccountFormState = { message: "failed" };

/** Hidden from people (and from the accessibility tree); scripts that fill every field fill it. */
function Honeypot({ label }: { label: string }) {
  return (
    <div aria-hidden="true" className="honeypot">
      <label>
        {label}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}

/** Which field an answer is about, so it is marked and gets the focus. */
function isWrong(state: AccountFormState, field: AccountField): boolean {
  return (
    state.fields?.includes(field) === true ||
    (state.message === "passwordRule" && field === "password") ||
    (state.message === "passwordsDiffer" && field === "confirm")
  );
}

/**
 * When the answer to a form is another page, the keyboard goes on from the top of it, as after any page is
 * opened. Otherwise the browser goes on from the form, which is hidden by then and lies behind the new
 * page: the next Tab landed in the footer (OI-S28, Chromium and Firefox).
 */
function useTopOfNextPage(form: RefObject<HTMLFormElement | null>, pending: boolean) {
  const sent = useRef(false);
  useEffect(() => {
    sent.current = pending;
  }, [pending]);
  useLayoutEffect(
    () => () => {
      const now = document.activeElement;
      // Somebody who has gone somewhere else meanwhile stays there.
      if (!sent.current || (now !== document.body && !form.current?.contains(now))) return;
      // Where Back to top puts it, too; no ring there (src/styles/interaction.css).
      document.getElementById("top")?.focus({ preventScroll: true });
    },
    [form],
  );
}

/** A form with its hidden language, message line and button; `children` are its fields. */
function AccountForm({
  form,
  formRef,
  locale,
  next,
  labels,
  onSubmit,
  check = () => true,
  shown = form.state,
  children,
}: {
  form: ReturnType<typeof useFormAction<AccountFormState>>;
  formRef: RefObject<HTMLFormElement | null>;
  locale: string;
  next?: string | undefined;
  labels: AccountFormLabels;
  onSubmit?: (data: FormData) => void;
  /** A last look before anything is sent; false keeps the form as it is, passwords included. */
  check?: () => boolean;
  /** The answer to show: the last one, unless the reader went back from it. */
  shown?: AccountFormState;
  children: ReactNode;
}) {
  const statusId = useId();
  useCorrection(formRef, shown, shown.message !== undefined && !shown.ok);
  useTopOfNextPage(formRef, form.pending);
  return (
    <form
      ref={formRef}
      action={form.action}
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        if (!check()) {
          event.preventDefault();
          return;
        }
        onSubmit?.(new FormData(event.currentTarget));
        form.onSubmit(event);
      }}
      className="account-form"
      aria-describedby={statusId}
      data-ready={form.hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {children}
      <FormMessage
        id={statusId}
        testId="account-message"
        labels={labels}
        said={{
          // The age reminder has its place beside the box.
          message:
            shown.message && shown.message !== "ageMissing" && !form.pending
              ? labels.messages[shown.message]
              : undefined,
          ok: shown.ok,
          connection: form.connection,
        }}
      />
      <SubmitButton
        pending={form.pending}
        label={labels.submit}
        pendingLabel={labels.submitting}
        className="button-wide"
      />
    </form>
  );
}

const entry = (data: FormData, name: string) => String(data.get(name) ?? "");

export function SignUpForm({
  locale,
  next,
  labels,
  age,
  agreement,
  terms,
}: {
  locale: string;
  /** The reading page to return to after confirming (checked again on the server). */
  next?: string | undefined;
  labels: EmailSentLabels;
  /** The words of the age confirmation. */
  age: { label: string; hint: string };
  /** What creating an account agrees to, with links to both texts. */
  agreement: ReactNode;
  /** The version of the Terms in force when the form was shown; none before the first. */
  terms?: string | undefined;
}) {
  const form = useFormAction<AccountFormState>(signUp, FAILED);
  const { state } = form;
  const formRef = useRef<HTMLFormElement>(null);
  const [entered, setEntered] = useState({ displayName: "", email: "" });
  const [password, setPassword] = useState("");
  // OI-S8: whether the box was ticked stays through a refused attempt, like the name and address.
  const [confirmed, setConfirmed] = useState(false);
  const [reminded, setReminded] = useState(false);
  const ageId = useId();
  // AUTH-03: the answer the reader went back from; the next answer is a new one.
  const [left, setLeft] = useState<AccountFormState | null>(null);
  const shown = state === left ? {} : state;

  useEffect(() => {
    if (left) formRef.current?.querySelector<HTMLInputElement>('input[name="email"]')?.focus();
  }, [left]);

  if (shown.ok) {
    return (
      <EmailSent
        email={entered.email}
        message={shown.message ? labels.messages[shown.message] : ""}
        labels={labels}
        testId="sign-up-sent"
        back={withReturn(`/${locale}/account/sign-up`, next)}
        onBack={() => setLeft(state)}
      >
        <ResendForm
          action={resendConfirmation}
          locale={locale}
          next={next}
          email={entered.email}
          justSent
          labels={labels}
        />
      </EmailSent>
    );
  }
  const wrongAge = !confirmed && (reminded || isWrong(shown, "age"));
  return (
    <AccountForm
      form={form}
      formRef={formRef}
      locale={locale}
      next={next}
      labels={labels}
      shown={shown}
      onSubmit={(data) => {
        setEntered({ displayName: entry(data, "displayName"), email: entry(data, "email") });
        setPassword("");
      }}
      check={() => {
        const box = formRef.current?.querySelector<HTMLInputElement>('input[name="age"]');
        if (!box || box.checked) return true;
        setReminded(true);
        box.focus();
        return false;
      }}
    >
      {terms && <input type="hidden" name="terms" value={terms} />}
      <Field
        label={labels.displayName}
        hint={labels.displayNameHint}
        name="displayName"
        autoComplete="nickname"
        required
        maxLength={60}
        defaultValue={entered.displayName}
        invalid={isWrong(shown, "displayName")}
      />
      <Field
        label={labels.email}
        type="email"
        name="email"
        autoComplete="email"
        required
        maxLength={254}
        spellCheck={false}
        defaultValue={entered.email}
        invalid={isWrong(shown, "email")}
      />
      <PasswordField
        label={labels.password}
        labels={labels}
        name="password"
        autoComplete="new-password"
        minLength={12}
        onInput={(event) => setPassword(event.currentTarget.value)}
        hint={<PasswordRules value={password} rules={labels.passwordRules} />}
        invalid={isWrong(shown, "password")}
      />
      <div className="age">
        <label className="tick">
          <input
            type="checkbox"
            name="age"
            value="confirmed"
            // Until the script is there the browser asks for it; then the words below do.
            required={!form.hydrated}
            aria-required="true"
            defaultChecked={confirmed}
            onChange={(event) => setConfirmed(event.currentTarget.checked)}
            aria-invalid={wrongAge || undefined}
            aria-describedby={`${ageId}-hint ${ageId}-message`}
          />
          <span>{age.label}</span>
        </label>
        <p id={`${ageId}-hint`} className="field-hint">
          {age.hint}
        </p>
        <p id={`${ageId}-message`} role="alert" className="age-message" data-testid="age-message">
          {wrongAge ? labels.messages.ageMissing : null}
        </p>
      </div>
      <p className="sign-up-agreement">{agreement}</p>
      <Honeypot label={labels.website} />
    </AccountForm>
  );
}

/**
 * The answer after asking for an email (AUTH-03): the same words for every address, known or not,
 * with the address this reader typed and a way to correct it. Focus moves here, because the form
 * it replaces is gone. The correction is also a plain link, so it opens in a new tab like any other.
 */
function EmailSent({
  email,
  message,
  labels,
  testId,
  back,
  onBack,
  children,
}: {
  email: string;
  message: string;
  labels: EmailSentLabels;
  testId: string;
  back: string;
  onBack: () => void;
  /** Asking for the email once more. */
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const textId = useId();
  useEffect(() => panel.current?.focus(), []);
  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-labelledby={textId}
      className="email-sent"
      data-testid={testId}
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
      <p className="field-hint">{labels.checkSpam}</p>
      {/* Without script the typed address is not known here: the form is one link away. */}
      {email ? children : null}
      <a
        href={back}
        className="text-link"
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

/** How long the button rests after an email was asked for: Auth sends to one address once a minute. */
const RESEND_REST_MS = 60_000;

/**
 * Asks for the same email once more (AUTH-04). The answer never says whether the address is known,
 * was already confirmed or was just written to. Supabase Auth keeps its own limits; the resting
 * button only saves the reader a wasted press.
 */
function ResendForm({
  action,
  locale,
  next,
  email,
  justSent = false,
  labels,
}: {
  action: typeof resendConfirmation;
  locale: string;
  next?: string | undefined;
  email: string;
  justSent?: boolean;
  labels: { resend: string; resendWait: string } & AccountFormLabels;
}) {
  const form = useFormAction<AccountFormState>(action, FAILED);
  const { state } = form;
  const [resting, setResting] = useState(justSent);
  const [answer, setAnswer] = useState(state);
  if (answer !== state) {
    setAnswer(state);
    if (state.ok) setResting(true);
  }
  const statusId = useId();
  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => setResting(false), RESEND_REST_MS);
    return () => clearTimeout(timer);
  }, [resting]);
  return (
    <form
      action={form.action}
      onSubmit={(event) => {
        if (resting) event.preventDefault();
        else form.onSubmit(event);
      }}
      className="resend-form"
      aria-describedby={statusId}
      data-testid="resend-form"
      data-resting={resting ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="email" value={email} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <button
        type="submit"
        className="button button-quiet"
        aria-disabled={resting || form.pending || undefined}
        aria-busy={form.pending || undefined}
      >
        {form.pending ? labels.submitting : labels.resend}
      </button>
      <FormMessage
        id={statusId}
        testId="resend-message"
        labels={labels}
        said={{
          message: state.ok
            ? `${labels.messages[state.message ?? "checkEmail"]} ${resting ? labels.resendWait : ""}`
            : state.message
              ? labels.messages[state.message]
              : resting
                ? labels.resendWait
                : undefined,
          ok: state.ok || !state.message,
          connection: form.connection,
        }}
      />
    </form>
  );
}

export function SignInForm({
  locale,
  next,
  labels,
}: {
  locale: string;
  next?: string | undefined;
  labels: SignInLabels;
}) {
  const form = useFormAction<AccountFormState>(signIn, FAILED);
  const formRef = useRef<HTMLFormElement>(null);
  // OD-09: the address stays after a refused attempt; the password never does.
  const [email, setEmail] = useState("");
  return (
    <>
      <AccountForm
        form={form}
        formRef={formRef}
        locale={locale}
        next={next}
        labels={labels}
        onSubmit={(data) => setEmail(entry(data, "email"))}
      >
        <Field
          label={labels.email}
          icon={mail}
          type="email"
          name="email"
          autoComplete="username"
          required
          maxLength={254}
          spellCheck={false}
          defaultValue={email}
          invalid={isWrong(form.state, "email")}
        />
        <PasswordField
          label={labels.password}
          labels={labels}
          icon={lock}
          name="password"
          autoComplete="current-password"
        />
      </AccountForm>
      {/* The same offer after every refusal, so it says nothing about the address. */}
      {form.state.message === "signInFailed" && email && !form.pending ? (
        <ResendForm
          key={email}
          action={resendConfirmation}
          locale={locale}
          next={next}
          email={email}
          labels={labels}
        />
      ) : null}
    </>
  );
}

export function ForgotPasswordForm({
  locale,
  next,
  labels,
}: {
  locale: string;
  next?: string | undefined;
  labels: EmailSentLabels;
}) {
  const form = useFormAction<AccountFormState>(requestPasswordReset, FAILED);
  const { state } = form;
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [left, setLeft] = useState<AccountFormState | null>(null);
  const shown = state === left ? {} : state;
  useEffect(() => {
    if (left) formRef.current?.querySelector<HTMLInputElement>('input[name="email"]')?.focus();
  }, [left]);

  if (shown.ok) {
    return (
      <EmailSent
        email={email}
        message={shown.message ? labels.messages[shown.message] : ""}
        labels={labels}
        testId="reset-sent"
        back={withReturn(`/${locale}/account/forgot-password`, next)}
        onBack={() => setLeft(state)}
      >
        <ResendForm
          action={requestPasswordReset}
          locale={locale}
          next={next}
          email={email}
          justSent
          labels={labels}
        />
      </EmailSent>
    );
  }
  return (
    <AccountForm
      form={form}
      formRef={formRef}
      locale={locale}
      next={next}
      labels={labels}
      shown={shown}
      onSubmit={(data) => setEmail(entry(data, "email"))}
    >
      <Field
        label={labels.email}
        icon={mail}
        type="email"
        name="email"
        autoComplete="email"
        required
        maxLength={254}
        spellCheck={false}
        defaultValue={email}
        invalid={isWrong(shown, "email")}
      />
      <Honeypot label={labels.website} />
    </AccountForm>
  );
}

export function NewPasswordForm({
  locale,
  next,
  labels,
  open,
}: {
  locale: string;
  next?: string | undefined;
  labels: AccountFormLabels;
  /** On the account's security page the form waits behind a button with these words. */
  open?: string | undefined;
}) {
  const form = useFormAction<AccountFormState>(setNewPassword, FAILED);
  const formRef = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState("");
  const fields = (
    <AccountForm
      form={form}
      formRef={formRef}
      locale={locale}
      next={next}
      labels={labels}
      onSubmit={() => setPassword("")}
    >
      <PasswordField
        label={labels.newPassword}
        labels={labels}
        icon={lock}
        name="password"
        autoComplete="new-password"
        minLength={12}
        onInput={(event) => setPassword(event.currentTarget.value)}
        hint={<PasswordRules value={password} rules={labels.passwordRules} />}
        invalid={isWrong(form.state, "password")}
      />
      <PasswordField
        label={labels.confirmPassword}
        labels={labels}
        icon={lock}
        name="confirm"
        autoComplete="new-password"
        minLength={12}
        invalid={isWrong(form.state, "confirm")}
      />
    </AccountForm>
  );
  if (!open) return fields;
  return (
    // An answer keeps it open, also when the page came back without script.
    <details className="disclosure" open={form.state.message ? true : undefined}>
      <summary className="button button-quiet" data-testid="password-open">
        {open}
      </summary>
      {fields}
    </details>
  );
}
