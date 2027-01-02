import type { ConfirmRequest } from "@/components/ui/ConfirmDialog";

/**
 * A Studio confirmation from one plain text: its question becomes the title, the rest explains
 * it ("Unpublish this work? The text is kept."). The confirming button repeats the action.
 */
export function question(text: string, confirm: string, danger = false): ConfirmRequest {
  const end = text.indexOf("? ");
  return {
    title: end < 0 ? text : text.slice(0, end + 1),
    text: end < 0 ? undefined : text.slice(end + 2),
    confirm,
    cancel: "Cancel",
    danger,
  };
}

/** The question before a change that readers see at once. */
export const publicChange = (confirm: string) =>
  question(
    "Change a published work? This work is published: readers will see the change at once.",
    confirm,
  );
