import type { ComponentProps, Ref } from "react";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { mostUsed, REACTION_EMOJI, totalOf, type ReactionCounts, type ReactionKind } from "./kinds";

/**
 * The line above the toolbar (owner, 2026-12-27): up to three of the most used reactions with
 * the total, one button that opens the list of names (a visitor's opens the guest prompt), and
 * the number of comments, which leads to them. Nothing for zero. The line itself holds no name
 * and no picture. Shared by the visitors' page and the readers' island.
 */
export function EngagementSummary({
  counts,
  comments,
  locale,
  labels,
  buttonRef,
  button,
}: {
  counts: ReactionCounts;
  /** "3 comments", or null without comments. */
  comments: string | null;
  locale: string;
  labels: { reactions: string; kinds: Record<ReactionKind, string> };
  buttonRef?: Ref<HTMLButtonElement>;
  button: Pick<ComponentProps<"button">, "onClick" | "popoverTarget">;
}) {
  const total = totalOf(counts);
  if (total === 0 && !comments) return null;
  const used = mostUsed(counts);
  return (
    <div className="engage-summary" data-testid="engagement-summary">
      {total > 0 ? (
        <button
          ref={buttonRef}
          type="button"
          className="engage-total"
          aria-haspopup="dialog"
          data-testid="reactions-open"
          {...button}
        >
          <span className="engage-emojis" aria-hidden="true">
            {used.map((kind) => (
              <span key={kind} className="reaction-emoji" data-kind={kind}>
                {REACTION_EMOJI[kind]}
              </span>
            ))}
          </span>
          <span className="sr-only">{labels.reactions}: </span>
          <span data-testid="reactions-total">{toLocaleDigits(total, locale)}</span>
          <span className="sr-only"> ({used.map((kind) => labels.kinds[kind]).join(", ")})</span>
        </button>
      ) : null}
      {comments ? (
        <a href="#comments" className="quiet-link engage-comments" data-testid="comments-count">
          {comments}
        </a>
      ) : null}
    </div>
  );
}
