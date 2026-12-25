"use client";

import { useActionState, useId } from "react";
import { question } from "@/components/admin/question";
import { useConfirmedSubmit } from "@/components/ui/use-confirmed-submit";
import { adminStyles } from "@/components/admin/styles";
import type { ActionState } from "@/features/publishing/actions";
import { useHydrated } from "@/lib/react/use-hydrated";
import {
  createPart,
  deletePart,
  setChapterDetails,
  setReadingDirection,
  setWorkCompletion,
  updatePart,
} from "./actions";
import type { CoverOption, PartRow } from "./queries";
import type { Completion } from "@/features/completion/completion";

function Outcome({ state }: { state: ActionState }) {
  return state.error ? (
    <p role="alert" className="text-sm font-medium text-danger">
      {state.error}
    </p>
  ) : (
    <p role="status" className="text-sm text-ink-muted">
      {state.done ?? ""}
    </p>
  );
}

function CoverSelect({
  name,
  value,
  options,
  label,
}: {
  name: string;
  value: string | null;
  options: CoverOption[];
  label: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <select id={id} name={name} defaultValue={value ?? ""} className={adminStyles.field}>
        <option value="">No cover</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function NewPartForm({ workId }: { workId: string }) {
  const [state, action, pending] = useActionState(createPart, {});
  const hydrated = useHydrated();
  const id = useId();
  return (
    <form action={action} className="space-y-2" data-testid="new-part">
      <input type="hidden" name="workId" value={workId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${id}-title`} className="font-medium">
            Part title
          </label>
          <input
            id={`${id}-title`}
            name="title"
            required
            maxLength={300}
            className={adminStyles.field}
          />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${id}-slug`} className="font-medium">
            Part web address
          </label>
          <input
            id={`${id}-slug`}
            name="slug"
            required
            maxLength={120}
            spellCheck={false}
            autoComplete="off"
            className={`${adminStyles.field} font-mono`}
          />
        </div>
      </div>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Adding…" : "Add part"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

export function PartForm({
  workId,
  part,
  covers,
}: {
  workId: string;
  part: PartRow;
  covers: CoverOption[];
}) {
  const [state, action, pending] = useActionState(updatePart, {});
  const [removed, remove, removing] = useActionState(deletePart, {});
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    question("Remove this part? Its chapters are kept and no longer belong to it.", "Remove part"),
  );
  const hydrated = useHydrated();
  const id = useId();
  return (
    <div className="space-y-2" data-testid="part" data-part={part.slug}>
      <form action={action} className="space-y-2">
        <input type="hidden" name="workId" value={workId} />
        <input type="hidden" name="partId" value={part.id} />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`${id}-title`} className="font-medium">
              Title of part “{part.title}”
            </label>
            <input
              id={`${id}-title`}
              name="title"
              required
              maxLength={300}
              defaultValue={part.title}
              className={adminStyles.field}
            />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`${id}-slug`} className="font-medium">
              Web address of part “{part.title}”
            </label>
            <input
              id={`${id}-slug`}
              name="slug"
              required
              maxLength={120}
              spellCheck={false}
              autoComplete="off"
              defaultValue={part.slug}
              className={`${adminStyles.field} font-mono`}
            />
          </div>
          <CoverSelect
            name="cover"
            value={part.coverId}
            options={covers}
            label={`Cover of part “${part.title}”`}
          />
        </div>
        <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
          {pending ? "Saving…" : `Save part “${part.title}”`}
        </button>
        <Outcome state={state} />
      </form>
      <form action={remove} onSubmit={onSubmit}>
        <input type="hidden" name="workId" value={workId} />
        <input type="hidden" name="partId" value={part.id} />
        <button type="submit" className={adminStyles.small} disabled={removing || !hydrated}>
          Remove part “{part.title}”
        </button>
        <Outcome state={removed} />
        {confirmDialog}
      </form>
    </div>
  );
}

/** On a chapter page: which part it belongs to and its cover. */
export function ChapterDetailsForm({
  workId,
  sectionId,
  parts,
  partId,
  covers,
  coverId,
}: {
  workId: string;
  sectionId: string;
  parts: PartRow[];
  partId: string | null;
  covers: CoverOption[];
  coverId: string | null;
}) {
  const [state, action, pending] = useActionState(setChapterDetails, {});
  const hydrated = useHydrated();
  const id = useId();
  return (
    <form action={action} className="space-y-2" data-testid="chapter-details">
      <input type="hidden" name="workId" value={workId} />
      <input type="hidden" name="sectionId" value={sectionId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${id}-part`} className="font-medium">
            Part
          </label>
          <select
            id={`${id}-part`}
            name="part"
            defaultValue={partId ?? ""}
            className={adminStyles.field}
          >
            <option value="">Not in a part</option>
            {parts.map((part) => (
              <option key={part.id} value={part.id}>
                {part.title}
              </option>
            ))}
          </select>
        </div>
        <CoverSelect name="cover" value={coverId} options={covers} label="Chapter cover" />
      </div>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Saving…" : "Save part and cover"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

/** The direction readers start in (manga and illustrated works). */
export function ReadingDirectionForm({
  workId,
  direction,
}: {
  workId: string;
  direction: "ltr" | "rtl";
}) {
  const [state, action, pending] = useActionState(setReadingDirection, {});
  const hydrated = useHydrated();
  const id = useId();
  return (
    <form
      action={action}
      className="space-y-2 rounded border border-parchment p-4"
      data-testid="reading-direction"
    >
      <input type="hidden" name="workId" value={workId} />
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={id} className="font-medium">
          Reading direction
        </label>
        <select id={id} name="direction" defaultValue={direction} className={adminStyles.field}>
          <option value="ltr">Left to right</option>
          <option value="rtl">Right to left</option>
        </select>
        <p className="text-ink-muted">
          The direction readers start in. A reader who changes it keeps their own choice.
        </p>
      </div>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Saving…" : "Save reading direction"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

/**
 * D5: whether readers are told the work is ongoing or complete (stories, manga and
 * illustrated works). Complete moves the ending (Read next, reactions and comments) to the
 * final chapter. Before migration 18 is applied it is shown as not yet available.
 */
export function CompletionForm({
  workId,
  state,
  available,
}: {
  workId: string;
  state: Completion | null;
  available: boolean;
}) {
  const [result, action, pending] = useActionState(setWorkCompletion, {});
  const hydrated = useHydrated();
  const id = useId();
  if (!available) {
    return (
      <p
        className="rounded border border-parchment p-4 text-sm text-ink-muted"
        data-testid="completion"
      >
        Completion status (ongoing or complete) becomes available once migration 18 is applied.
      </p>
    );
  }
  return (
    <form
      action={action}
      className="space-y-2 rounded border border-parchment p-4"
      data-testid="completion"
    >
      <input type="hidden" name="workId" value={workId} />
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={id} className="font-medium">
          Completion status
        </label>
        <select id={id} name="state" defaultValue={state ?? "unset"} className={adminStyles.field}>
          <option value="unset">Not set (nothing is shown)</option>
          <option value="ongoing">Ongoing</option>
          <option value="complete">Complete</option>
        </select>
        <p className="text-ink-muted">
          Shown to readers on the work&apos;s page. When complete, Read next, reactions and comments
          follow the final chapter instead of the work&apos;s page.
        </p>
      </div>
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Saving…" : "Save completion status"}
      </button>
      <Outcome state={result} />
    </form>
  );
}
