/** The database's own explanations for refusing a translation link (migration 16, FR-19). */
const REFUSALS = new Set([
  "Choose both works.",
  "A work cannot be a translation of itself.",
  "Restore the work from Trash before linking it.",
  "That work is itself a translation; link to its original instead.",
  "This work is already linked to other works; remove that link first.",
  "The original or one of its translations is already in this language.",
  "These works are already linked.",
  "This is the original: remove the link from each translation instead.",
  "This work is not linked to a translation.",
]);

/** What the administrator is told; fixed wording only, never a raw database message. */
export function explainTranslationError(code: string | undefined, message: string | undefined) {
  if (message && REFUSALS.has(message)) return message;
  switch (code) {
    case "42501":
      return "Your session has ended. Sign in again.";
    case "P0002":
      return "One of the works no longer exists.";
    case "PT409":
      return "The link changed in another window. Reload the page and try again.";
    default:
      return "The link could not be changed. Nothing was changed; try again.";
  }
}
