import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/ui/Icon";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { shortDate } from "@/lib/i18n/dates";
import { GUEST_PROMPT_ID } from "@/features/reading/guest";
import { getReadableWorkComments, getWorkComments } from "./queries";
import type { CommentLabels, ThreadComment } from "./CommentThread";
import { CommentsIsland } from "./CommentsIsland";
import { commentLang, type CommentError } from "./schema";

const ERRORS = [
  "signIn",
  "invalid",
  "rateLimited",
  "rejected",
  "notAllowed",
  "failed",
] as const satisfies readonly CommentError[];

/**
 * The comments of a published work (Phase 5 C4): cached public comments (dates formatted here,
 * on the server, so the island never formats them differently) and the reader's island.
 * Compact since P7-5: one heading line with the count, tighter entries.
 */
export async function Comments({
  workId,
  locale,
  perRequest = false,
}: {
  workId: string;
  locale: "ne" | "en";
  /** C7: a protected work's comments, read with the reader's session and never cached. */
  perRequest?: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "Comments" });
  // A failed read hides the comments; the work itself still shows.
  const data = await (perRequest ? getReadableWorkComments(workId) : getWorkComments(workId)).catch(
    () => null,
  );
  if (!data) return null;
  const labels: CommentLabels = {
    write: t("write"),
    reply: t("reply"),
    post: t("post"),
    posting: t("posting"),
    edit: t("edit"),
    save: t("save"),
    cancel: t("cancel"),
    remove: t("remove"),
    removeConfirm: t("removeConfirm"),
    report: t("report"),
    reportReason: t("reportReason"),
    reportSend: t("reportSend"),
    reported: t("reported"),
    edited: t("edited"),
    signIn: t("signIn"),
    closed: t("closed"),
    empty: t("empty"),
    website: t("website"),
    limit: t("limit"),
    errors: Object.fromEntries(ERRORS.map((key) => [key, t(`errors.${key}`)])) as Record<
      CommentError,
      string
    >,
  };
  const comments: ThreadComment[] = data.comments.map((comment) => ({
    id: comment.id,
    parentId: comment.parentId,
    author: comment.author,
    body: comment.body,
    // Day, month and year in both languages (P7-5, as on every reader page).
    date: shortDate(comment.createdAt, locale),
    edited: comment.editedAt !== null,
  }));
  return (
    <section aria-labelledby="comments-heading" className="comments">
      <h2 id="comments-heading" className="comments-heading">
        <Icon name="comment" className="site-icon" />
        {t("title")}
        {comments.length > 0 ? (
          <span className="comments-count" data-testid="comments-count">
            {toLocaleDigits(comments.length, locale)}
          </span>
        ) : null}
      </h2>
      <CommentsIsland workId={workId} enabled={data.enabled} comments={comments} labels={labels}>
        <StaticThread comments={comments} enabled={data.enabled} labels={labels} />
      </CommentsIsland>
    </section>
  );
}

/**
 * What visitors get: the field to write (trying to write opens the guest prompt, a native
 * popover with no script of its own), then the public comments as text. The writing controls
 * come before the comments (owner, 2026-12-17), as in the readers' island.
 */
function StaticThread({
  comments,
  enabled,
  labels,
}: {
  comments: ThreadComment[];
  enabled: boolean;
  labels: CommentLabels;
}) {
  const ids = new Set(comments.map((comment) => comment.id));
  const topLevel = comments.filter((comment) => !comment.parentId || !ids.has(comment.parentId));
  const item = (comment: ThreadComment) => (
    <article className="comment" data-testid="comment" aria-labelledby={`comment-${comment.id}`}>
      <header className="comment-by">
        <span id={`comment-${comment.id}`} className="comment-author">
          {comment.author}
        </span>
        <span className="comment-date">{comment.date}</span>
        {comment.edited ? (
          <span className="comment-date" data-testid="comment-edited">
            {labels.edited}
          </span>
        ) : null}
      </header>
      <p
        className="whitespace-pre-wrap break-words"
        lang={commentLang(comment.body)}
        data-testid="comment-body"
      >
        {comment.body}
      </p>
    </article>
  );
  return (
    <div data-testid="comments" data-ready="" className="comment-thread">
      {!enabled ? (
        <p className="text-ink-muted">{labels.closed}</p>
      ) : (
        <button
          type="button"
          className="comment-start"
          popoverTarget={GUEST_PROMPT_ID}
          aria-haspopup="dialog"
        >
          {labels.write}
        </button>
      )}
      {topLevel.length === 0 ? <p className="text-ink-muted">{labels.empty}</p> : null}
      <ol className="comment-list">
        {topLevel.map((comment) => {
          const replies = comments.filter((reply) => reply.parentId === comment.id);
          return (
            <li key={comment.id} className="comment-item">
              {item(comment)}
              {replies.length > 0 ? (
                <ol className="comment-replies">
                  {replies.map((reply) => (
                    <li key={reply.id}>{item(reply)}</li>
                  ))}
                </ol>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
