import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/AdminNav";
import { listModeration, type ModerationComment } from "@/features/comments/moderation";
import {
  dismissReports,
  removeComment,
  setCommentStatus,
} from "@/features/comments/moderation-actions";
import { commentLang } from "@/features/comments/schema";
import { ActionButton } from "@/features/publishing/forms";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Comments" };

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

const STATUS: Record<ModerationComment["status"], string> = {
  approved: "Public",
  hidden: "Hidden",
  spam: "Spam",
  pending: "Held (earlier policy)",
};

/*
 * Comment moderation (Phase 5 C4; post-moderation, ADR-018 revised 2026-12-10). Comments are
 * public as soon as the database checks pass; here the author hides, marks as spam, restores
 * or removes them and resolves reports. Every change is audited by the database. Comment text
 * is shown as plain text only.
 */
export default async function CommentsPage() {
  const viewer = await requireAdminPage();
  const { reported, recent } = await listModeration();

  return (
    <>
      <AdminNav current="/admin/comments" userId={viewer.userId} />
      <div className="space-y-10">
        <header className="space-y-2">
          <h1 className="font-display text-3xl">Comments</h1>
          <p className="text-ink-muted">
            Readers&apos; comments are public at once. Hide or remove anything that breaks the house
            rules; every action is recorded in the audit log.
          </p>
        </header>
        <section aria-labelledby="reported" className="space-y-4">
          <h2 id="reported" className="text-2xl">
            Reported ({reported.length})
          </h2>
          {reported.length === 0 ? (
            <p className="text-ink-muted">No open reports.</p>
          ) : (
            <CommentList comments={reported} testId="reported-comments" />
          )}
        </section>
        <section aria-labelledby="recent" className="space-y-4">
          <h2 id="recent" className="text-2xl">
            Recent
          </h2>
          {recent.length === 0 ? (
            <p className="text-ink-muted">No comments yet.</p>
          ) : (
            <CommentList comments={recent} testId="recent-comments" />
          )}
        </section>
      </div>
    </>
  );
}

function CommentList({ comments, testId }: { comments: ModerationComment[]; testId: string }) {
  return (
    <ul className="divide-y divide-parchment" data-testid={testId}>
      {comments.map((comment) => (
        <li
          key={comment.id}
          className="space-y-3 py-4"
          data-testid="moderation-comment"
          data-status={comment.status}
        >
          <p className="flex flex-wrap gap-x-3 text-sm">
            <span className="font-medium">{comment.author}</span>
            <span className="text-ink-muted">on {comment.workTitle}</span>
            <span className="text-ink-muted">
              {dateTime.format(new Date(comment.createdAt))} UTC
            </span>
            {comment.editedAt ? <span className="text-ink-muted">Edited</span> : null}
            <span className="font-medium" data-testid="moderation-status">
              {STATUS[comment.status]}
            </span>
          </p>
          <p className="whitespace-pre-wrap break-words" lang={commentLang(comment.body)}>
            {comment.body}
          </p>
          {comment.reports.length > 0 ? (
            <ul className="space-y-1 text-sm" aria-label="Reports">
              {comment.reports.map((report, index) => (
                <li key={index} className="whitespace-pre-wrap break-words">
                  Report ({dateTime.format(new Date(report.createdAt))} UTC): {report.reason}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap gap-3">
            {comment.status === "approved" ? (
              <>
                <ActionButton
                  action={setCommentStatus}
                  fields={{ commentId: comment.id, status: "hidden" }}
                  label="Hide"
                />
                <ActionButton
                  action={setCommentStatus}
                  fields={{ commentId: comment.id, status: "spam" }}
                  label="Mark as spam"
                />
              </>
            ) : (
              <ActionButton
                action={setCommentStatus}
                fields={{ commentId: comment.id, status: "approved" }}
                label={comment.status === "pending" ? "Publish" : "Restore"}
                confirm={
                  comment.status === "pending"
                    ? "Publish this comment, held under the earlier policy?"
                    : undefined
                }
              />
            )}
            {comment.reports.length > 0 ? (
              <ActionButton
                action={dismissReports}
                fields={{ commentId: comment.id }}
                label="Resolve reports"
              />
            ) : null}
            <ActionButton
              action={removeComment}
              fields={{ commentId: comment.id }}
              label="Remove"
              variant="danger"
              confirm="Remove this comment permanently? Its replies stay."
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
