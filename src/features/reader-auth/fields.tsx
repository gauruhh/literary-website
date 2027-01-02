"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";
import { Glyph } from "@/components/ui/Glyph";
import { eye, eyeOff } from "@/components/ui/icon-paths";
import { useHydrated } from "@/lib/react/use-hydrated";
import type { ConnectionLabels } from "@/lib/react/use-connection";

/*
 * The parts every reader account form is made of (P7-7 A): a labelled field with its icon and
 * hint, a password that can be shown, one message line and one button. Native controls with their
 * own validation; strings and icons' names come from the caller. The strict policy of the account
 * pages applies: classes only, never a style attribute.
 */

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type"> & {
  label: string;
  /** Path data from ./icon-paths, drawn before the text. */
  icon?: string;
  hint?: ReactNode;
  invalid?: boolean | undefined;
};

export function Field({
  label,
  icon,
  hint,
  invalid,
  type = "text",
  children,
  ...input
}: FieldProps & { type?: "text" | "email" | "password" }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-box" data-icon={icon ? "" : undefined}>
        {icon ? <Glyph d={icon} className="field-icon" /> : null}
        <input
          {...input}
          id={id}
          type={type}
          aria-invalid={invalid || undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
        {children}
      </div>
      {hint ? (
        <div id={`${id}-hint`} className="field-hint">
          {hint}
        </div>
      ) : null}
    </div>
  );
}

export type PasswordLabels = { showPassword: string; hidePassword: string };

/** Hidden unless the reader asks to see it, and hidden again whenever its form is sent. */
export function PasswordField({ labels, ...props }: FieldProps & { labels: PasswordLabels }) {
  const [visible, setVisible] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const hydrated = useHydrated();
  useEffect(() => {
    const form = toggle.current?.form;
    const hide = () => setVisible(false);
    form?.addEventListener("submit", hide);
    return () => form?.removeEventListener("submit", hide);
  }, [hydrated]);
  const name = visible ? labels.hidePassword : labels.showPassword;
  return (
    <Field
      required
      maxLength={256}
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      {...props}
      type={visible ? "text" : "password"}
    >
      {/* Works only with script, so it is offered only then; its place is always kept. */}
      {hydrated ? (
        <button
          ref={toggle}
          type="button"
          className="key-toggle"
          aria-label={name}
          title={name}
          onClick={() => setVisible(!visible)}
        >
          <Glyph d={visible ? eyeOff : eye} />
        </button>
      ) : null}
    </Field>
  );
}

/** The password rule as a list; a point is marked once what is typed meets it. */
const RULES = [
  (value: string) => value.length >= 12,
  (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value),
  (value: string) => /\d/.test(value),
];

export function PasswordRules({ value, rules }: { value: string; rules: readonly string[] }) {
  return (
    <ul className="password-rules">
      {rules.map((rule, index) => (
        <li key={rule} data-met={RULES[index]?.(value) ? "" : undefined}>
          {rule}
        </li>
      ))}
    </ul>
  );
}

export type Said = {
  /** The answer to the last attempt, already in the page's language. */
  message?: string | undefined;
  ok?: boolean | undefined;
  connection: keyof ConnectionLabels | null;
};

/** One line for what happened. Always rendered, so screen readers announce it when it appears. */
export function FormMessage({
  id,
  said,
  labels,
  testId,
}: {
  id: string;
  said: Said;
  labels: { connection: ConnectionLabels };
  testId: string;
}) {
  // Empty, it is already the quiet kind: a screen reader then hears "Saved." arrive in it.
  const calm = said.ok || said.connection !== null || !said.message;
  return (
    <p
      id={id}
      role={calm ? "status" : "alert"}
      className="form-message"
      data-kind={calm ? "calm" : "problem"}
      data-testid={testId}
    >
      {said.connection ? labels.connection[said.connection] : (said.message ?? null)}
    </p>
  );
}

/**
 * The form's button. While the answer is awaited it keeps the focus and says so (aria-disabled,
 * not disabled); the form itself ignores a second press (useFormAction).
 */
export function SubmitButton({
  pending,
  label,
  pendingLabel,
  className = "",
  disabled,
}: {
  pending: boolean;
  label: string;
  pendingLabel: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <>
      <button
        type="submit"
        className={`button ${className}`}
        disabled={disabled}
        aria-disabled={pending || undefined}
        aria-busy={pending || undefined}
      >
        {pending ? pendingLabel : label}
      </button>
      <span role="status" className="sr-only">
        {pending ? pendingLabel : ""}
      </span>
    </>
  );
}

/** After a refused attempt, the focus goes to the field to correct (never to a calm answer). */
export function useCorrection(
  form: RefObject<HTMLFormElement | null>,
  answer: object,
  go: boolean,
) {
  useEffect(() => {
    if (!go) return;
    const first = (selector: string) =>
      form.current?.querySelector<HTMLInputElement>(selector) ?? null;
    (
      first(':is(input, textarea)[aria-invalid="true"]') ?? first('input[type="password"]')
    )?.focus();
  }, [form, answer, go]);
}
