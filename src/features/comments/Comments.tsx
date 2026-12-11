import { getFormatter, getTranslations } from "next-intl/server";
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
 */
export async function Comments({
  workId,
  slug,
  locale,
  perRequest = false,
}: {
  workId: string;
  slug: string;
  locale: "ne" | "en";
  /** C7: a protected work's comments, read with the reader's session and never cached. */
  perRequest?: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "Comments" });
  const format = await getFormatter({ locale });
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
  const next = encodeURIComponent(
    perRequest ? `/${locale}/account/read/${slug}` : `/${locale}/works/${slug}`,
  );
  const signInHref = `/${locale}/account/sign-in?next=${next}`;
  const comments: ThreadComment[] = data.comments.map((comment) => ({
    id: comment.id,
    parentId: comment.parentId,
    author: comment.author,
    body: comment.body,
    date: format.dateTime(new Date(comment.createdAt), { dateStyle: "medium" }),
    edited: comment.editedAt !== null,
  }));
  return (
    <section aria-labelledby="comments-heading" className="border-t border-parchment py-10">
      <h2 id="comments-heading" className="text-2xl">
        {t("title")}
      </h2>
      <div className="mt-6">
        <CommentsIsland
          workId={workId}
          enabled={data.enabled}
          comments={comments}
          signInHref={signInHref}
          labels={labels}
        >
          <StaticThread
            comments={comments}
            enabled={data.enabled}
            signInHref={signInHref}
            labels={labels}
          />
        </CommentsIsland>
      </div>
    </section>
  );
}

/** What visitors get: the public comments as text, and a way to sign in; no script of its own. */
function StaticThread({
  comments,
  enabled,
  signInHref,
  labels,
}: {
  comments: ThreadComment[];
  enabled: boolean;
  signInHref: string;
  labels: CommentLabels;
}) {
  const ids = new Set(comments.map((comment) => comment.id));
  const topLevel = comments.filter((comment) => !comment.parentId || !ids.has(comment.parentId));
  const item = (comment: ThreadComment) => (
    <article className="space-y-2" data-testid="comment" aria-labelledby={`comment-${comment.id}`}>
      <header className="flex flex-wrap items-baseline gap-x-3 text-sm">
        <span id={`comment-${comment.id}`} className="font-medium">
          {comment.author}
        </span>
        <span className="text-ink-muted">{comment.date}</span>
        {comment.edited ? (
          <span className="text-ink-muted" data-testid="comment-edited">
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
    <div data-testid="comments" data-ready="" className="space-y-8">
      {topLevel.length === 0 ? <p className="text-ink-muted">{labels.empty}</p> : null}
      <ol className="space-y-8">
        {topLevel.map((comment) => {
          const replies = comments.filter((reply) => reply.parentId === comment.id);
          return (
            <li key={comment.id} className="space-y-6">
              {item(comment)}
              {replies.length > 0 ? (
                <ol className="space-y-6 border-l border-parchment pl-5">
                  {replies.map((reply) => (
                    <li key={reply.id}>{item(reply)}</li>
                  ))}
                </ol>
              ) : null}
            </li>
          );
        })}
      </ol>
      {!enabled ? (
        <p className="text-ink-muted">{labels.closed}</p>
      ) : (
        <p>
          <a href={signInHref} className="inline-flex min-h-6 items-center underline">
            {labels.signIn}
          </a>
        </p>
      )}
    </div>
  );
}
