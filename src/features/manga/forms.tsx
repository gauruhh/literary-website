"use client";

import { useActionState } from "react";
import { adminStyles } from "@/components/admin/styles";
import { useHydrated } from "@/lib/react/use-hydrated";
import { confirmMangaImport, type ConfirmState } from "./actions";

/** "Confirm the imported appearance" (plan requirement 4; database function from migration 10). */
export function ConfirmImportForm({
  sectionId,
  version,
  warnings,
}: {
  sectionId: string;
  version: number;
  warnings: number;
}) {
  const [state, action, pending] = useActionState<ConfirmState, FormData>(confirmMangaImport, {});
  const hydrated = useHydrated();
  return (
    <form action={action} className="space-y-2" data-testid="confirm-import">
      <input type="hidden" name="sectionId" value={sectionId} />
      <input type="hidden" name="version" value={version} />
      {warnings > 0 ? (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="acknowledge" className="mt-1 h-4 w-4" disabled={!hydrated} />
          <span>
            I have reviewed the {warnings} warning{warnings === 1 ? "" : "s"} above and compared the
            pages with the original.
          </span>
        </label>
      ) : null}
      <button type="submit" className={adminStyles.primary} disabled={pending || !hydrated}>
        {pending ? "Working…" : "Confirm the imported appearance"}
      </button>
      {state.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state.done ? (
        <p role="status" className="text-sm font-medium">
          {state.done}
        </p>
      ) : null}
    </form>
  );
}
