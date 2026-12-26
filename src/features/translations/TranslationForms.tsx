"use client";

import { useId } from "react";
import { question } from "@/components/admin/question";
import { useConfirmedSubmit } from "@/components/ui/use-confirmed-submit";
import { adminStyles } from "@/components/admin/styles";
import { useStudioAction } from "@/components/admin/use-studio-action";
import { useHydrated } from "@/lib/react/use-hydrated";
import { linkTranslation, unlinkTranslation, type TranslationState } from "./actions";

function Outcome({ state }: { state: TranslationState }) {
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

/**
 * Link this work with another (FR-19). `fixedRole` is set when this work is already an
 * original (it can only gain translations); otherwise the administrator says which is which.
 */
export function LinkTranslationForm({
  workId,
  candidates,
  fixedRole,
}: {
  workId: string;
  candidates: { id: string; label: string }[];
  fixedRole?: "original";
}) {
  const [state, formAction, pending, keep] = useStudioAction(linkTranslation);
  const hydrated = useHydrated();
  const roleName = useId();
  if (candidates.length === 0) {
    return <p className="studio-note">No other work can be linked now.</p>;
  }
  return (
    <form action={formAction} ref={keep} className="space-y-2" data-testid="link-translation">
      <input type="hidden" name="workId" value={workId} />
      <label className="block text-sm">
        <span className="font-medium">
          {fixedRole ? "Link a translation of this work" : "Link with another work"}
        </span>
        <select name="partnerId" className={adminStyles.field} defaultValue="">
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
      {fixedRole ? (
        <input type="hidden" name="role" value="original" />
      ) : (
        <fieldset className="space-y-1 text-sm">
          <legend className="font-medium">Which is the original?</legend>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name={"role"}
              value="original"
              className="size-5"
              aria-describedby={roleName}
            />
            This work is the original; the chosen work is its translation
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name={"role"} value="translation" className="size-5" />
            This work is a translation of the chosen work
          </label>
          <p id={roleName} className="text-ink-muted">
            A link never publishes, hides or changes either text.
          </p>
        </fieldset>
      )}
      <button type="submit" className={adminStyles.secondary} disabled={pending || !hydrated}>
        {pending ? "Linking…" : "Link"}
      </button>
      <Outcome state={state} />
    </form>
  );
}

/** Removes one work's link (asks first). */
export function UnlinkTranslationButton({ workId, label }: { workId: string; label: string }) {
  const [state, formAction, pending] = useStudioAction(unlinkTranslation);
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    question("Remove this translation link? Both works stay as they are.", "Remove the link"),
  );
  const hydrated = useHydrated();
  return (
    <form action={formAction} className="inline-flex flex-col gap-1" onSubmit={onSubmit}>
      <input type="hidden" name="workId" value={workId} />
      <button
        type="submit"
        className={adminStyles.small}
        disabled={pending || !hydrated}
        aria-label={label}
      >
        {pending ? "Removing…" : "Remove link"}
      </button>
      <Outcome state={state} />
      {confirmDialog}
    </form>
  );
}
