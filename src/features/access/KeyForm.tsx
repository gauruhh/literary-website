"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Glyph } from "@/components/ui/Glyph";
import { eye, eyeOff } from "@/components/ui/icon-paths";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { useFormAction } from "@/lib/react/use-form-action";
import { redeemKey, type KeyFormState } from "./reader-actions";

export type KeyFormLabels = {
  label: string;
  help: string;
  show: string;
  hide: string;
  unlock: string;
  unlocking: string;
  messages: Record<NonNullable<KeyFormState["message"]>, string>;
  connection: ConnectionLabels;
};

/**
 * The key form on a protected work's reading address (Phase 5 C7; states and show/hide P7-6 B).
 * The key is hidden unless the reader asks to see it, hidden again on sending, and cleared after
 * every attempt (the form state never holds it). A wrong key puts the focus back in the field;
 * the other answers are calm notices that say what to do, never how many attempts are left.
 */
export function KeyForm({
  locale,
  workId,
  slug,
  chapter,
  labelledBy,
  labels,
}: {
  locale: "ne" | "en";
  workId: string;
  slug: string;
  /** The chapter to open once unlocked. */
  chapter?: string | undefined;
  /** The heading that names the form. */
  labelledBy: string;
  labels: KeyFormLabels;
}) {
  const { state, action, pending, connection, hydrated, onSubmit } = useFormAction<KeyFormState>(
    redeemKey,
    { message: "failed" },
  );
  const [visible, setVisible] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const wrong = state.message === "invalid";

  useEffect(() => {
    if (state.message === "invalid") field.current?.focus();
  }, [state]);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        // One attempt at a time: attempts are limited, so a double press must not use two.
        onSubmit(event);
        setVisible(false);
      }}
      className="key-form"
      data-testid="key-form"
      data-ready={hydrated ? "" : undefined}
      aria-labelledby={labelledBy}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="workId" value={workId} />
      <input type="hidden" name="slug" value={slug} />
      {chapter ? <input type="hidden" name="chapter" value={chapter} /> : null}
      <label htmlFor={`${id}-key`} className="key-label">
        {labels.label}
      </label>
      <div className="key-field">
        <input
          ref={field}
          id={`${id}-key`}
          name="key"
          type={visible ? "text" : "password"}
          required
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={wrong || undefined}
          aria-describedby={`${id}-status ${id}-help`}
          data-testid="key-input"
        />
        {/* Works only with script, so it is offered only then; its place is always kept. */}
        {hydrated ? (
          <button
            type="button"
            className="key-toggle"
            aria-label={visible ? labels.hide : labels.show}
            title={visible ? labels.hide : labels.show}
            aria-controls={`${id}-key`}
            onClick={() => setVisible(!visible)}
            data-testid="key-toggle"
          >
            <Glyph d={visible ? eyeOff : eye} />
          </button>
        ) : null}
      </div>
      <p
        id={`${id}-status`}
        role="alert"
        className="key-message"
        data-kind={connection ?? state.message}
        data-testid="key-message"
      >
        {connection
          ? labels.connection[connection]
          : state.message && !pending
            ? labels.messages[state.message]
            : ""}
      </p>
      {/* aria-disabled, not disabled: the button keeps the focus while the key is checked. */}
      <button
        type="submit"
        className="button"
        aria-disabled={pending || undefined}
        aria-busy={pending || undefined}
        data-testid="key-submit"
      >
        {pending ? labels.unlocking : labels.unlock}
      </button>
      <p role="status" className="sr-only">
        {pending ? labels.unlocking : ""}
      </p>
      <p id={`${id}-help`} className="key-help">
        {labels.help}
      </p>
    </form>
  );
}
