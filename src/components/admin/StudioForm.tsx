"use client";

import type { ReactNode } from "react";
import { useConfirmedSubmit } from "@/components/ui/use-confirmed-submit";
import { useHydrated } from "@/lib/react/use-hydrated";
import { question } from "./question";
import { adminStyles } from "./styles";
import { useStudioAction } from "./use-studio-action";

type State = { error?: string; done?: string };

/**
 * A Studio form around one Server Action: its fields (plain ones, written by the page), one button
 * and one line for the outcome. What was typed stays when the answer is an error.
 */
export function StudioForm({
  action,
  fields = {},
  label,
  confirm,
  variant = "primary",
  testId,
  children,
}: {
  action: (state: State, form: FormData) => Promise<State>;
  fields?: Record<string, string | number>;
  label: string;
  /** Asked first: "Question? What happens." */
  confirm?: string;
  variant?: "primary" | "secondary" | "danger" | "small";
  testId?: string;
  children?: ReactNode;
}) {
  const [state, send, pending, keep] = useStudioAction<State>(action);
  const hydrated = useHydrated();
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    confirm ? question(confirm, label, variant === "danger") : null,
  );
  return (
    <form
      action={send}
      ref={keep}
      onSubmit={onSubmit}
      className="studio-form"
      data-testid={testId}
      data-ready={hydrated ? "" : undefined}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={String(value)} />
      ))}
      {children}
      <button
        type="submit"
        className={adminStyles[variant]}
        disabled={!hydrated}
        aria-disabled={pending || undefined}
        onClick={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        {pending ? "Working…" : label}
      </button>
      {state.error ? (
        <p role="alert" className="studio-error">
          {state.error}
        </p>
      ) : (
        <p role="status" className="studio-note">
          {state.done ?? ""}
        </p>
      )}
      {confirmDialog}
    </form>
  );
}
