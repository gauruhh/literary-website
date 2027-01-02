"use client";

import { useId, useState } from "react";
import { question } from "@/components/admin/question";
import { useConfirmedSubmit } from "@/components/ui/use-confirmed-submit";
import { adminStyles } from "@/components/admin/styles";
import { useStudioAction } from "@/components/admin/use-studio-action";
import { useHydrated } from "@/lib/react/use-hydrated";
import type { ActionState } from "./actions";

/*
 * Small client forms around the publishing Server Actions (Phase 3 M4). Every form works
 * with the keyboard, reports its outcome in a live region (status for success, alert for an
 * error), and destructive actions ask first. The server re-checks everything.
 */

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

function Outcome({ state }: { state: ActionState }) {
  if (state.error) {
    return (
      <p role="alert" className="studio-error">
        {state.error}
      </p>
    );
  }
  return (
    <p role="status" className="studio-note">
      {state.done ?? ""}
    </p>
  );
}

function Hidden({ fields }: { fields: Record<string, string | number> }) {
  return (
    <>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={String(value)} />
      ))}
    </>
  );
}

/** One button that runs one action, optionally after a confirmation question. */
export function ActionButton({
  action,
  fields,
  label,
  confirm,
  variant = "secondary",
  ariaLabel,
}: {
  action: Action;
  fields: Record<string, string | number>;
  label: string;
  confirm?: string;
  variant?: keyof typeof adminStyles;
  ariaLabel?: string;
}) {
  const [state, formAction, pending] = useStudioAction(action);
  const hydrated = useHydrated();
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    confirm ? question(confirm, label, variant === "danger") : null,
  );
  return (
    <form action={formAction} className="inline-flex flex-col gap-1" onSubmit={onSubmit}>
      <Hidden fields={fields} />
      <button
        type="submit"
        className={adminStyles[variant]}
        disabled={pending || !hydrated}
        aria-label={ariaLabel}
      >
        {pending ? "Working…" : label}
      </button>
      <Outcome state={state} />
      {confirmDialog}
    </form>
  );
}

/**
 * Permanent deletion: the web address must be typed again, then confirmed once more.
 * Nothing is deleted automatically, and the server checks the address too.
 */
export function TypedConfirmForm({
  action,
  fields,
  slug,
  label,
  warning,
}: {
  action: Action;
  fields: Record<string, string | number>;
  slug: string;
  label: string;
  warning: string;
}) {
  const [state, formAction, pending, keep] = useStudioAction(action);
  const [typed, setTyped] = useState("");
  const hydrated = useHydrated();
  const id = useId();
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    question(`${warning} This cannot be undone.`, label, true),
  );
  return (
    <form action={formAction} ref={keep} className="space-y-2" onSubmit={onSubmit}>
      <Hidden fields={fields} />
      <label htmlFor={id} className="block text-sm">
        To delete permanently, type <code className="font-mono">{slug}</code>
      </label>
      <div className="flex flex-wrap items-end gap-2">
        <input
          id={id}
          name="confirm"
          autoComplete="off"
          spellCheck={false}
          className={`${adminStyles.field} max-w-xs font-mono`}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
        <button
          type="submit"
          className={adminStyles.danger}
          disabled={pending || !hydrated || typed.trim() !== slug}
        >
          {pending ? "Deleting…" : label}
        </button>
      </div>
      <Outcome state={state} />
      {confirmDialog}
    </form>
  );
}

/** Add a chapter: title and web address; it opens in the editor. */
export function NewChapterForm({ action, workId }: { action: Action; workId: string }) {
  const [state, formAction, pending, keep] = useStudioAction(action);
  const hydrated = useHydrated();
  const id = useId();
  return (
    <form
      action={formAction}
      ref={keep}
      className="space-y-3"
      data-ready={hydrated ? "" : undefined}
    >
      <input type="hidden" name="workId" value={workId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="font-medium">Chapter title</span>
          <input name="title" required maxLength={300} className={adminStyles.field} />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Chapter web address</span>
          <input
            name="slug"
            required
            maxLength={120}
            spellCheck={false}
            autoComplete="off"
            aria-describedby={`${id}-hint`}
            className={`${adminStyles.field} font-mono`}
          />
          <span id={`${id}-hint`} className="mt-1 block text-ink-muted">
            Lowercase Latin letters, digits and hyphens (for example: chapter-one).
          </span>
        </label>
      </div>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Adding…" : "Add chapter"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

export function NewCollectionForm({ action }: { action: Action }) {
  const [state, formAction, pending, keep] = useStudioAction(action);
  const hydrated = useHydrated();
  return (
    <form
      action={formAction}
      ref={keep}
      className="space-y-3"
      data-ready={hydrated ? "" : undefined}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="font-medium">Kind</span>
          <select name="kind" defaultValue="series" className={adminStyles.field}>
            <option value="series">Series (for example a poetry series)</option>
            <option value="collection">Collection</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium">Language</span>
          <select name="lang" defaultValue="ne" className={adminStyles.field}>
            <option value="ne">Nepali</option>
            <option value="en">English</option>
            <option value="mixed">Nepali and English</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium">Title</span>
          <input name="title" required maxLength={300} className={adminStyles.field} />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Web address</span>
          <input
            name="slug"
            required
            maxLength={120}
            spellCheck={false}
            autoComplete="off"
            className={`${adminStyles.field} font-mono`}
          />
        </label>
      </div>
      <button type="submit" className={adminStyles.primary} disabled={pending || !hydrated}>
        {pending ? "Creating…" : "Create"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

/** The work's own description (catalogue metadata), saved to the draft. */
export function WorkDescriptionForm({
  action,
  workId,
  lang,
  description,
}: {
  action: Action;
  workId: string;
  lang: string;
  description: string;
}) {
  const [state, formAction, pending, keep] = useStudioAction(action);
  const hydrated = useHydrated();
  const id = useId();
  return (
    <form action={formAction} ref={keep} className="studio-section" data-testid="work-description">
      <Hidden fields={{ workId }} />
      <label htmlFor={id} className="block text-sm font-medium">
        Description (optional)
      </label>
      <textarea
        id={id}
        name="description"
        maxLength={2000}
        rows={3}
        lang={lang}
        defaultValue={description}
        aria-describedby={`${id}-help`}
        className={adminStyles.field}
      />
      <p id={`${id}-help`} className="studio-note">
        Your own short description of the work, in its language. It is shown in listings and link
        previews, and it is the only text on a protected work&apos;s public page. Saved to the
        draft: readers see it after the next Publish.
      </p>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Saving…" : "Save description"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

export function CollectionDetailsForm({
  action,
  collectionId,
  title,
  description,
  lang,
}: {
  action: Action;
  collectionId: string;
  title: string;
  description: string;
  lang: string | undefined;
}) {
  const [state, formAction, pending, keep] = useStudioAction(action);
  const hydrated = useHydrated();
  return (
    <form action={formAction} ref={keep} className="space-y-3">
      <input type="hidden" name="collectionId" value={collectionId} />
      <label className="block text-sm">
        <span className="font-medium">Title</span>
        <input
          name="title"
          required
          maxLength={300}
          lang={lang}
          defaultValue={title}
          className={adminStyles.field}
        />
      </label>
      <label className="block text-sm">
        <span className="font-medium">Description (optional)</span>
        <textarea
          name="description"
          maxLength={2000}
          rows={3}
          lang={lang}
          defaultValue={description}
          className={adminStyles.field}
        />
      </label>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Saving…" : "Save details"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

export function AddEntryForm({
  action,
  collectionId,
  candidates,
}: {
  action: Action;
  collectionId: string;
  candidates: { id: string; label: string }[];
}) {
  const [state, formAction, pending, keep] = useStudioAction(action);
  const hydrated = useHydrated();
  if (candidates.length === 0) {
    return <p className="studio-note">Every work is already in this collection.</p>;
  }
  return (
    <form action={formAction} ref={keep} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="collectionId" value={collectionId} />
      <label className="block text-sm">
        <span className="font-medium">Add a work</span>
        <select name="workId" className={adminStyles.field} defaultValue="">
          <option value="" disabled>
            Choose a work…
          </option>
          {candidates.map((work) => (
            <option key={work.id} value={work.id}>
              {work.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Adding…" : "Add"}
      </button>
      <div className="basis-full">
        <Outcome state={state} />
      </div>
    </form>
  );
}

/** Adds a published work to the home favourites (D3); at most three, checked again by the server. */
export function AddFavouriteForm({
  action,
  candidates,
  full,
}: {
  action: Action;
  candidates: { id: string; label: string }[];
  full: boolean;
}) {
  const [state, formAction, pending, keep] = useStudioAction(action);
  const hydrated = useHydrated();
  if (full) {
    return (
      <p className="studio-note" data-testid="favourites-full">
        Three favourites are chosen. Remove one to choose another.
      </p>
    );
  }
  if (candidates.length === 0) {
    return <p className="studio-note">No other published work to choose.</p>;
  }
  return (
    <form
      action={formAction}
      ref={keep}
      className="flex flex-wrap items-end gap-2"
      data-testid="add-favourite"
    >
      <label className="block text-sm">
        <span className="font-medium">Add a favourite</span>
        <select name="workId" className={adminStyles.field} defaultValue="">
          <option value="" disabled>
            Choose a published work…
          </option>
          {candidates.map((work) => (
            <option key={work.id} value={work.id}>
              {work.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Adding…" : "Add"}
      </button>
      <div className="basis-full">
        <Outcome state={state} />
      </div>
    </form>
  );
}
