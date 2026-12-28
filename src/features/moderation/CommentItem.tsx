import Link from "next/link";
import { REPORT_CATEGORIES } from "@/features/comments/reports";
import { commentLang } from "@/features/comments/text";
import { ActionButton } from "@/features/publishing/forms";
import { studioDateTime } from "@/lib/studio-dates";
import { closeFlag, judgeComment } from "./actions";
import type { CommentCase, Evidence, Flag } from "./data";
import { FLAG_NAMES, KEPT_NAMES } from "./labels";

/*
 * Comments and flags on the Studio's Moderation pages. Everything a person wrote is shown as plain
 * text. Who reported something is told to the administrator only.
 */
export const Time = ({ at }: { at: string }) => <time dateTime={at}>{studioDateTime(at)}</time>;

export const ReaderLink = ({ id, name }: { id: string; name: string }) => (
  <Link href={`/admin/moderation/reader/${id}`} className="studio-link" prefetch={false}>
    {name}
  </Link>
);

const STATUS: Record<CommentCase["status"], string> = {
  approved: "Public",
  hidden: "Hidden",
  spam: "Spam",
  pending: "Held (earlier policy)",
};

export function CommentItem({
  comment,
  plain = false,
}: {
  comment: CommentCase;
  /** Already on this reader's page: no link to it. */
  plain?: boolean;
}) {
  const { id, status, review, reports, replies } = comment;
  const field = { commentId: id };
  return (
    <div className="studio-case" data-testid="comment-case" data-status={status}>
      <p className="studio-note comment-facts">
        {plain ? (
          <strong>{comment.author}</strong>
        ) : (
          <ReaderLink id={comment.user} name={comment.author} />
        )}
        <span>
          {comment.reply ? "Reply on" : "On"} {comment.work ?? comment.slug}
        </span>
        <Time at={comment.created} />
        {comment.edited ? <span>Edited</span> : null}
        <span className="studio-status" data-status={status}>
          {review ? "Hidden for now, waiting for you" : STATUS[status]}
        </span>
      </p>
      <p className="written" lang={commentLang(comment.body)}>
        {comment.body}
      </p>
      {reports.length > 0 ? (
        <ul className="comment-reports" aria-label="Reports">
          {reports.map((report, index) => (
            <li key={index}>
              <strong>{REPORT_CATEGORIES[report.category]}</strong>
              {report.reason ? `: ${report.reason}` : ""}
              <span className="studio-note comment-facts">
                {report.serious ? <span className="studio-urgent">Serious</span> : null}
                <span>
                  By <ReaderLink id={report.by_id} name={report.by} />
                </span>
                <Time at={report.at} />
              </span>
              {report.words ? (
                <span className="studio-note">When reported it said: “{report.words}”</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="studio-actions">
        {status !== "approved" || reports.length > 0 ? (
          <ActionButton
            action={judgeComment}
            fields={{ ...field, verdict: "keep" }}
            label={status === "approved" ? "Dismiss the report" : "Make public"}
          />
        ) : null}
        {status === "hidden" && !review ? null : (
          <ActionButton action={judgeComment} fields={{ ...field, verdict: "hide" }} label="Hide" />
        )}
        {status === "spam" ? null : (
          <ActionButton
            action={judgeComment}
            fields={{ ...field, verdict: "spam" }}
            label="Mark as spam"
          />
        )}
        <ActionButton
          action={judgeComment}
          fields={{ ...field, verdict: "remove" }}
          label="Remove"
          variant="danger"
          confirm={
            replies > 0
              ? `Remove this comment permanently? Its ${replies === 1 ? "reply goes" : `${replies} replies go`} with it.`
              : "Remove this comment permanently? Nothing is left in its place."
          }
        />
      </div>
    </div>
  );
}

export function FlagItem({ flag }: { flag: Flag }) {
  return (
    <div className="studio-case" data-testid="flag" data-kind={flag.kind}>
      <p className="comment-facts">
        <strong>{FLAG_NAMES[flag.kind] ?? flag.kind}</strong>
        {flag.kind === "serious_report" ? <span className="studio-urgent">Urgent</span> : null}
      </p>
      <p className="studio-note comment-facts">
        <ReaderLink id={flag.user} name={flag.reader} />
        <Time at={flag.last} />
        {flag.times > 1 ? <span>{flag.times} times</span> : null}
      </p>
      {flag.comment ? <CommentItem comment={flag.comment} /> : null}
      <div className="studio-actions">
        <ActionButton action={closeFlag} fields={{ id: flag.id }} label="Checked, close" />
      </div>
    </div>
  );
}

export function EvidenceItem({ item }: { item: Evidence }) {
  return (
    <div className="studio-case" data-testid="evidence">
      <p className="studio-note comment-facts">
        <strong>{KEPT_NAMES[item.what] ?? item.what}</strong>
        {item.user && item.reader ? <ReaderLink id={item.user} name={item.reader} /> : null}
        {item.work ? <span>On {item.work}</span> : null}
        <Time at={item.at} />
      </p>
      <p className="written" lang={commentLang(item.body)}>
        {item.body}
      </p>
      {item.reports.length > 0 ? (
        <p className="studio-note">
          Reported as{" "}
          {[...new Set(item.reports.map(({ category }) => REPORT_CATEGORIES[category]))].join(", ")}
        </p>
      ) : null}
    </div>
  );
}
