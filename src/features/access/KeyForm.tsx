"use client";

import { useActionState, useId } from "react";
import { useHydrated } from "@/lib/react/use-hydrated";
import { redeemKey, type KeyFormState } from "./reader-actions";

export type KeyFormLabels = {
  title: string;
  label: string;
  help: string;
  unlock: string;
  unlocking: string;
  messages: Record<NonNullable<KeyFormState["message"]>, string>;
};

/**
 * The key form on a protected work's reading address (Phase 5 C7). The field is a password
 * field so the key is not shown on screen; it is cleared after every attempt (the form state
 * never holds it).
 */
export function KeyForm({
  locale,
  workId,
  slug,
  labels,
}: {
  locale: "ne" | "en";
  workId: string;
  slug: string;
  labels: KeyFormLabels;
}) {
  const [state, action, pending] = useActionState(redeemKey, {});
  const hydrated = useHydrated();
  const id = useId();
  return (
    <form
      action={action}
      className="space-y-4"
      data-testid="key-form"
      data-ready={hydrated ? "" : undefined}
      aria-describedby={`${id}-status`}
    >
      <h2 className="text-2xl">{labels.title}</h2>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="workId" value={workId} />
      <input type="hidden" name="slug" value={slug} />
      <div>
        <label htmlFor={`${id}-key`} className="block text-sm font-medium">
          {labels.label}
        </label>
        <input
          id={`${id}-key`}
          name="key"
          type="password"
          required
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          aria-describedby={`${id}-help`}
          className="mt-1 block w-full rounded border border-parchment bg-paper px-3 py-2 text-ink focus-visible:outline-2 focus-visible:outline-offset-2"
          data-testid="key-input"
        />
        <p id={`${id}-help`} className="mt-1 text-sm text-ink-muted">
          {labels.help}
        </p>
      </div>
      <p
        id={`${id}-status`}
        role="status"
        className="text-sm font-medium"
        data-testid="key-message"
      >
        {state.message ? labels.messages[state.message] : ""}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 items-center justify-center rounded bg-ink px-5 text-paper hover:opacity-90 disabled:opacity-60"
      >
        {pending ? labels.unlocking : labels.unlock}
      </button>
    </form>
  );
}
