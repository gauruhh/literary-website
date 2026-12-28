"use client";

import { useFormAction } from "@/lib/react/use-form-action";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { markNotifications, type MarkState } from "./actions";

/** One press: read, unread, or everything read. Without script it is an ordinary form. */
export function MarkButton({
  locale,
  id,
  read = true,
  label,
  about,
  failed,
  connection,
}: {
  locale: string;
  id?: string;
  read?: boolean;
  label: string;
  /** Which notice, for whoever hears the buttons one after another. */
  about?: string;
  failed: string;
  connection: ConnectionLabels;
}) {
  const form = useFormAction<MarkState>(markNotifications, { problem: true });
  const said = form.connection
    ? connection[form.connection]
    : form.state.problem && !form.pending
      ? failed
      : "";
  return (
    <form action={form.action} onSubmit={form.onSubmit} className="mark">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="read" value={read ? "1" : "0"} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <button type="submit" className="scarlet-link" aria-disabled={form.pending || undefined}>
        {label}
        {about ? <span className="sr-only">: {about}</span> : null}
      </button>
      <span role="status" className="field-note">
        {said}
      </span>
    </form>
  );
}
