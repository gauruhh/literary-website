import type { ReactNode } from "react";
import { Avatar, NoAvatar } from "@/components/ui/Avatar";
import { GUEST_PROMPT_ID } from "@/features/reading/guest";
import type { CommentLabels, ThreadComment } from "./CommentThread";
import { commentLang } from "./text";

/** One comment as everyone sees it: the picture beside the name, the date and the words. */
export function CommentShell({
  comment,
  edited,
  own = false,
  body = true,
  children,
}: {
  comment: ThreadComment;
  /** The word "Edited" in the page's language. */
  edited: string;
  own?: boolean;
  /** False while its writer is changing it. */
  body?: boolean;
  children?: ReactNode;
}) {
  if (comment.hidden) {
    return (
      <p id={`comment-${comment.id}`} className="comments-note" data-testid="comment-hidden">
        {comment.hidden}
      </p>
    );
  }
  return (
    <article
      // Where a notice about a reply leads (CommentThread opens, scrolls and focuses it).
      id={`comment-${comment.id}`}
      tabIndex={-1}
      className="comment"
      data-testid="comment"
      // Left out for everyone else: an undefined value would still be named in the page's data.
      {...(own ? { "data-own": "" } : null)}
      aria-labelledby={`comment-${comment.id}-by`}
    >
      <Avatar
        src={comment.avatar && `/api/avatar/${comment.avatar}`}
        initial={comment.initial}
        size="small"
      />
      <div className="comment-main">
        <header className="comment-by">
          <span id={`comment-${comment.id}-by`} className="comment-author">
            {comment.author}
          </span>
          <span className="comment-date">{comment.date}</span>
          {comment.edited ? (
            <span className="comment-date" data-testid="comment-edited">
              {edited}
            </span>
          ) : null}
        </header>
        {body ? (
          <p className="comment-text" lang={commentLang(comment.body)} data-testid="comment-body">
            {comment.body}
          </p>
        ) : null}
        {children}
      </div>
    </article>
  );
}

/** The closed field with an empty picture: it opens the page's guest prompt. */
export function ComposeInvitation({
  labels,
  disabled = false,
  onPress,
}: {
  labels: Pick<CommentLabels, "write" | "placeholder">;
  /** While the reader's own state loads: pressing is remembered instead. */
  disabled?: boolean;
  onPress?: () => void;
}) {
  return (
    <div className="compose">
      <NoAvatar />
      <button
        type="button"
        className="comment-start"
        aria-label={labels.write}
        {...(disabled
          ? { onClick: onPress }
          : { popoverTarget: GUEST_PROMPT_ID, "aria-haspopup": "dialog" as const })}
      >
        {labels.placeholder}
      </button>
    </div>
  );
}
