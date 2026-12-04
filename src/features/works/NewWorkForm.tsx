"use client";

import { useActionState, useId } from "react";
import { useHydrated } from "@/lib/react/use-hydrated";
import { createWork, type CreateWorkState } from "./actions";
import { CREATABLE_KINDS, KIND_LABELS, LANGS, LANG_LABELS } from "./schema";

const field =
  "mt-1 block w-full rounded border border-parchment bg-paper px-3 py-2 text-ink " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text";

function FieldError({ id, message }: { id: string; message?: string | undefined }) {
  return message ? (
    <p id={id} className="mt-1 text-sm font-medium text-danger">
      {message}
    </p>
  ) : null;
}

export function NewWorkForm() {
  const [state, action, pending] = useActionState<CreateWorkState, FormData>(createWork, {});
  const hydrated = useHydrated();
  const id = useId();
  const errors = state.fieldErrors ?? {};

  return (
    <form action={action} className="max-w-xl space-y-5" data-ready={hydrated ? "" : undefined}>
      <label className="block">
        <span className="font-medium">Form</span>
        <select name="kind" className={field} defaultValue="poem" aria-describedby={`${id}-kind`}>
          {CREATABLE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </option>
          ))}
        </select>
        <FieldError id={`${id}-kind`} message={errors.kind} />
      </label>
      <label className="block">
        <span className="font-medium">Language of the text</span>
        <select name="lang" className={field} defaultValue="ne" aria-describedby={`${id}-lang`}>
          {LANGS.map((lang) => (
            <option key={lang} value={lang}>
              {LANG_LABELS[lang]}
            </option>
          ))}
        </select>
        <FieldError id={`${id}-lang`} message={errors.lang} />
      </label>
      <label className="block">
        <span className="font-medium">Title</span>
        <input
          name="title"
          required
          maxLength={300}
          className={field}
          aria-describedby={`${id}-title`}
        />
        <FieldError id={`${id}-title`} message={errors.title} />
      </label>
      <label className="block">
        <span className="font-medium">Web address</span>
        <span id={`${id}-slug-hint`} className="block text-sm text-ink-muted">
          Lowercase Latin letters, digits and hyphens, for example <code>first-rain</code>. Used in
          the public link once published.
        </span>
        <input
          name="slug"
          required
          maxLength={120}
          spellCheck={false}
          autoCapitalize="off"
          className={field}
          aria-describedby={`${id}-slug-hint ${id}-slug`}
        />
        <FieldError id={`${id}-slug`} message={errors.slug} />
      </label>
      <p role="alert" className="min-h-6 text-sm font-medium text-danger">
        {state.error}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 items-center rounded bg-ink px-5 font-medium text-paper hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text"
      >
        {pending ? "Creating…" : "Create and open the editor"}
      </button>
    </form>
  );
}
