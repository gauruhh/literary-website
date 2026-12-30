import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/ui/Icon";
import type { CommentLabels, ThreadComment } from "@/features/comments/CommentThread";
import { CommentShell, ComposeInvitation } from "@/features/comments/CommentParts";
import { getReadableWorkComments, getWorkComments } from "@/features/comments/queries";
import { REPORT_KEYS } from "@/features/comments/reports";
import type { CommentError } from "@/features/comments/text";
import { arrangeThreads, ThreadList } from "@/features/comments/thread";
import { initialOf } from "@/features/reader-auth/initial";
import { GUEST_PROMPT_ID } from "@/features/reading/guest";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import { shortDate } from "@/lib/i18n/dates";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { EngagementIsland } from "./EngagementIsland";
import { EngagementSummary } from "./EngagementSummary";
import { emptyCounts, REACTION_KINDS, type ReactionKind } from "./kinds";
import { getReactionCounts, getReadableReactionCounts } from "./queries";
import type { EngagementLabels } from "./ReaderEngagement";

const ERRORS = [
  "signIn",
  "invalid",
  "rateLimited",
  "rejected",
  "notAllowed",
  "failed",
  "suspended",
  "paused",
  "terms",
] as const satisfies readonly CommentError[];

/**
 * Reactions and comments of a published work (Phase 5 C3 and C4; the owner's approved pictures,
 * 2026-12-27): the totals, a compact toolbar with Like and Comment, one line to write in, and
 * the comments, newest first (dates formatted here, so the island never formats them
 * differently). Everything here is server-rendered and cached; a reader with a session gets
 * their own controls from the island.
 */
export async function Engagement({
  workId,
  locale,
  perRequest = false,
}: {
  workId: string;
  locale: "ne" | "en";
  /** C7: a protected work's totals and comments, read with the reader's session, never cached. */
  perRequest?: boolean;
}) {
  const r = await getTranslations({ locale, namespace: "Reactions" });
  const t = await getTranslations({ locale, namespace: "Comments" });
  // A failed read hides only the totals or the comments; the work itself still shows.
  const [counts, data] = await Promise.all([
    (perRequest ? getReadableReactionCounts(workId) : getReactionCounts(workId)).catch(() =>
      emptyCounts(),
    ),
    (perRequest ? getReadableWorkComments(workId) : getWorkComments(workId)).catch(() => null),
  ]);
  const commentLabels: CommentLabels = {
    write: t("write"),
    placeholder: t("placeholder"),
    reply: t("reply"),
    post: t("post"),
    postReply: t("postReply"),
    posting: t("posting"),
    posted: t("posted"),
    edit: t("edit"),
    save: t("save"),
    cancel: t("cancel"),
    remove: t("remove"),
    removeConfirm: t("removeConfirm"),
    removeConfirmText: t("removeConfirmText"),
    removed: t("removed"),
    removedLate: t("removedLate"),
    report: t("report"),
    reportReason: t("reportReason"),
    reportCategories: REPORT_KEYS.map((key) => [key, t(`category.${key}`)]),
    reportSerious: t("reportSerious"),
    reportWords: t("reportWords"),
    reportOther: t("reportOther"),
    openAccount: t("openAccount"),
    reportSend: t("reportSend"),
    reported: t("reported"),
    edited: t("edited"),
    closed: t("closed"),
    website: t("website"),
    guidelines: t("guidelines"),
    limit: t("limit"),
    characters: t("characters"),
    showAll: t("showAll", { count: toLocaleDigits(data?.total ?? 0, locale) }),
    errors: Object.fromEntries(ERRORS.map((key) => [key, t(`errors.${key}`)])) as Record<
      CommentError,
      string
    >,
    connection: await connectionLabels(locale),
  };
  const labels: EngagementLabels = {
    reactions: r("title"),
    like: r("like"),
    choose: r("choose"),
    comment: t("comment"),
    kinds: Object.fromEntries(REACTION_KINDS.map((kind) => [kind, r(kind)])) as Record<
      ReactionKind,
      string
    >,
    notice: r("notice"),
    people: r("people"),
    all: r("all"),
    more: r("more"),
    close: r("close"),
    loading: r("loading"),
    nobody: r("nobody"),
    unnamed: r("unnamed"),
    retry: r("retry"),
    listFailed: r("listFailed"),
    listUnavailable: r("listUnavailable"),
    rateLimited: r("rateLimited"),
    failed: r("failed"),
    suspended: commentLabels.errors.suspended,
    paused: commentLabels.errors.paused,
    terms: commentLabels.errors.terms,
    comments: commentLabels,
  };
  const comments = data
    ? {
        enabled: data.enabled,
        total:
          data.total > 0
            ? t("total", { count: data.total, shown: toLocaleDigits(data.total, locale) })
            : null,
        list: data.comments.map((comment): ThreadComment => ({
          id: comment.id,
          parentId: comment.parentId,
          author: comment.author,
          initial: initialOf(comment.author),
          avatar: comment.avatar,
          body: comment.body,
          // Day, month and year in both languages (P7-5, as on every reader page).
          date: shortDate(comment.createdAt, locale),
          edited: comment.editedAt !== null,
          ...(comment.place ? { hidden: t(comment.place === "gone" ? "gone" : "hidden") } : {}),
        })),
      }
    : null;
  return (
    <section
      id="comments"
      aria-labelledby="comments-heading"
      className="engagement"
      data-testid="engagement"
    >
      <h2 id="comments-heading" className="sr-only">
        {r("title")} · {t("title")}
      </h2>
      <EngagementIsland
        workId={workId}
        locale={locale}
        counts={counts}
        comments={comments}
        labels={labels}
      >
        <VisitorEngagement counts={counts} comments={comments} locale={locale} labels={labels} />
      </EngagementIsland>
      {data && data.comments.length < data.total ? (
        <p className="comments-note" data-testid="comments-older">
          {t("olderNotShown", { count: toLocaleDigits(data.comments.length, locale) })}
        </p>
      ) : null}
    </section>
  );
}

/**
 * What visitors get: the same look with no script of its own. Every way of taking part opens
 * the guest prompt (a native popover), which leads to signing in and back to this work.
 */
function VisitorEngagement({
  counts,
  comments,
  locale,
  labels,
}: Pick<React.ComponentProps<typeof EngagementIsland>, "counts" | "comments"> & {
  locale: string;
  labels: EngagementLabels;
}) {
  const prompt = { popoverTarget: GUEST_PROMPT_ID, "aria-haspopup": "dialog" } as const;
  const { shown, rest } = arrangeThreads(comments?.list ?? []);
  const item = (comment: ThreadComment, isReply: boolean) => (
    <CommentShell comment={comment} edited={labels.comments.edited}>
      {comments?.enabled && !isReply ? (
        <div className="comment-actions">
          <button type="button" {...prompt}>
            {labels.comments.reply}
          </button>
        </div>
      ) : null}
    </CommentShell>
  );
  return (
    <>
      <EngagementSummary
        counts={counts}
        comments={comments?.total ?? null}
        locale={locale}
        labels={labels}
        button={{ popoverTarget: GUEST_PROMPT_ID }}
      />
      <div className="engage-bar" data-testid="engagement-toolbar">
        <div className="engage-half" data-testid="reactions" data-ready="">
          <button
            type="button"
            className="engage-button engage-like"
            data-testid="like"
            {...prompt}
          >
            <span className="engage-face">
              <Icon name="heart" className="engage-icon" />
              <span className="engage-label">{labels.like}</span>
              <Icon name="down" className="engage-chevron" />
            </span>
          </button>
        </div>
        {comments?.enabled ? (
          <div className="engage-half">
            <button
              type="button"
              className="engage-button engage-comment"
              data-testid="comment-button"
              {...prompt}
            >
              <span className="engage-face">
                <Icon name="bubble" className="engage-icon" />
                <span className="engage-label">{labels.comment}</span>
              </span>
            </button>
          </div>
        ) : null}
      </div>
      {comments ? (
        <div data-testid="comments" data-ready="" className="comment-thread">
          {comments.enabled ? (
            <ComposeInvitation labels={labels.comments} />
          ) : (
            <p className="comments-note">{labels.comments.closed}</p>
          )}
          {shown.length > 0 ? <ThreadList threads={shown} item={item} /> : null}
          {rest.length > 0 ? (
            <details className="comments-more" data-testid="comments-more">
              <summary className="comments-more-toggle">{labels.comments.showAll}</summary>
              <ThreadList threads={rest} item={item} />
            </details>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
