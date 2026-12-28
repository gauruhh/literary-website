import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { listModeration, type ModerationComment } from "@/features/comments/moderation";
import { commentLang } from "@/features/comments/text";
import { judgeComment } from "@/features/moderation/actions";
import { ReaderLink } from "@/features/moderation/CommentItem";
import { ActionButton } from "@/features/publishing/forms";
import { requireAdminPage } from "@/lib/auth/session";
import { studioDateTime } from "@/lib/studio-dates";

export const metadata: Metadata = { title: "Comments" };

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
      <div className="studio-page">
        <header className="studio-head">
          <div>
            <h1>Comments</h1>
            <p>
              Readers&apos; comments are public at once. Hide or remove anything that breaks the
              house rules; every action is recorded.
            </p>
          </div>
        </header>
        <section aria-labelledby="reported" className="studio-section">
          <h2 id="reported">Reported{reported ? ` (${reported.length})` : ""}</h2>
          {reported === null ? (
            <p>
              <Link href="/admin/moderation?view=reports" className="studio-link">
                Reports are in Moderation
              </Link>
            </p>
          ) : reported.length === 0 ? (
            <p className="studio-note">No open reports.</p>
          ) : (
            <CommentList comments={reported} testId="reported-comments" />
          )}
        </section>
        <section aria-labelledby="recent" className="studio-section">
          <h2 id="recent">Recent</h2>
          {recent.length === 0 ? (
            <p className="studio-note">No comments yet.</p>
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
    <ul className="studio-comments" data-testid={testId}>
      {comments.map((comment) => (
        <li key={comment.id} data-testid="moderation-comment" data-status={comment.status}>
          <p className="studio-note comment-facts">
            {comment.userId ? (
              <ReaderLink id={comment.userId} name={comment.author} />
            ) : (
              <strong>{comment.author}</strong>
            )}
            <span>on {comment.workTitle}</span>
            <time dateTime={comment.createdAt}>{studioDateTime(comment.createdAt)}</time>
            {comment.editedAt ? <span>Edited</span> : null}
            <span
              className="studio-status"
              data-status={comment.status}
              data-testid="moderation-status"
            >
              {STATUS[comment.status]}
            </span>
          </p>
          <p className="whitespace-pre-wrap break-words" lang={commentLang(comment.body)}>
            {comment.body}
          </p>
          {comment.reports.length > 0 ? (
            <ul className="comment-reports" aria-label="Reports">
              {comment.reports.map((report, index) => (
                <li key={index} className="whitespace-pre-wrap break-words">
                  Report ({studioDateTime(report.createdAt)}): {report.reason}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="studio-actions">
            {comment.status === "approved" ? (
              <>
                <ActionButton
                  action={judgeComment}
                  fields={{ commentId: comment.id, verdict: "hide" }}
                  label="Hide"
                />
                <ActionButton
                  action={judgeComment}
                  fields={{ commentId: comment.id, verdict: "spam" }}
                  label="Mark as spam"
                />
              </>
            ) : (
              <ActionButton
                action={judgeComment}
                fields={{ commentId: comment.id, verdict: "keep" }}
                label={comment.status === "pending" ? "Publish" : "Restore"}
                confirm={
                  comment.status === "pending"
                    ? "Publish this comment, held under the earlier policy?"
                    : undefined
                }
              />
            )}
            {comment.status === "approved" && comment.reports.length > 0 ? (
              <ActionButton
                action={judgeComment}
                fields={{ commentId: comment.id, verdict: "keep" }}
                label="Resolve reports"
              />
            ) : null}
            <ActionButton
              action={judgeComment}
              fields={{ commentId: comment.id, verdict: "remove" }}
              label="Remove"
              variant="danger"
              confirm="Remove this comment permanently? Its replies go with it."
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
