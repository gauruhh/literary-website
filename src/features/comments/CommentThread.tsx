"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useConnection, type ConnectionLabels } from "@/lib/react/use-connection";
import {
  deleteComment,
  editComment,
  myComments,
  postComment,
  reportComment,
  type CommentResult,
  type MyComments,
} from "./actions";
import { COMMENT_MAX, commentLang, type CommentError } from "./schema";
import { GUEST_PROMPT_ID } from "@/features/reading/guest";
import { arrangeThreads, ThreadList } from "./thread";

/*
 * Comments island (Phase 5 C4). The public comments arrive with the cached page (text only,
 * rendered as React text: never HTML). The reader's own state (which comments are theirs,
 * which they reported) is asked for after hydration; visitors without a session cookie make
 * no request. Every action is decided by the database; this only shows the answer.
 */

export type ThreadComment = {
  id: string;
  parentId: string | null;
  author: string;
  /** The first letter of the name, and the comment to ask for the picture by (or null). */
  initial: string | null;
  avatar: string | null;
  body: string;
  date: string;
  edited: boolean;
};

export type CommentLabels = {
  write: string;
  reply: string;
  post: string;
  posting: string;
  edit: string;
  save: string;
  cancel: string;
  remove: string;
  removeConfirm: string;
  removeConfirmText: string;
  removed: string;
  report: string;
  reportReason: string;
  reportSend: string;
  reported: string;
  edited: string;
  signIn: string;
  closed: string;
  empty: string;
  website: string;
  limit: string;
  /** "Show all comments" with the total, already in the page's digits. */
  showAll: string;
  errors: Record<CommentError, string>;
  connection: ConnectionLabels;
};

const field =
  "mt-1 block w-full rounded border border-parchment bg-paper px-3 py-2 text-ink " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text";
const primary =
  "inline-flex min-h-11 items-center justify-center rounded bg-ink px-5 py-2 font-medium " +
  "text-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "focus-visible:outline-sepia-text disabled:opacity-60";
const quiet =
  "inline-flex min-h-6 items-center text-sm underline underline-offset-4 " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text " +
  "disabled:opacity-60";

type Mine = { signedIn: boolean; own: Set<string>; reported: Set<string> };

function hasSessionCookie() {
  return /(?:^|;\s*)sb-[^=]*-auth-token/.test(document.cookie);
}

export function CommentThread({
  workId,
  enabled,
  comments,
  labels,
}: {
  workId: string;
  enabled: boolean;
  comments: ThreadComment[];
  labels: CommentLabels;
}) {
  const [mine, setMine] = useState<Mine | null>(null);
  const [error, setError] = useState<CommentError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [replying, setReplying] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { connection, guard } = useConnection();
  const { confirm, confirmDialog } = useConfirm();
  const statusRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let live = true;
    const none: MyComments = { signedIn: false, own: [], reported: [] };
    (hasSessionCookie() ? myComments(workId) : Promise.resolve(none))
      .catch(() => none)
      .then((result) => {
        if (live) {
          setMine({
            signedIn: result.signedIn,
            own: new Set(result.own),
            reported: new Set(result.reported),
          });
        }
      });
    return () => {
      live = false;
    };
  }, [workId]);

  /** Runs an action; on success applies `then`, otherwise shows the reader's message. */
  function run(
    action: () => Promise<CommentResult>,
    then: (result: CommentResult & { ok: true }) => void,
  ) {
    if (pending) return;
    setError(null);
    setNotice(null);
    // Offline: nothing is sent, and what the reader wrote stays in its field.
    if (!guard()) return;
    startTransition(async () => {
      const result = await action().catch((): CommentResult => ({ ok: false, error: "failed" }));
      if (result.ok) then(result);
      else {
        if (result.error === "signIn")
          setMine({ signedIn: false, own: new Set(), reported: new Set() });
        setError(result.error);
      }
    });
  }

  /** Asks first; then the comment goes, and the focus moves to the line that says so. */
  async function remove(commentId: string) {
    const agreed = await confirm({
      title: labels.removeConfirm,
      text: labels.removeConfirmText,
      confirm: labels.remove,
      cancel: labels.cancel,
      danger: true,
    });
    if (!agreed) return;
    run(
      () => deleteComment({ workId, commentId }),
      () => {
        setNotice(labels.removed);
        statusRef.current?.focus();
      },
    );
  }

  const addOwn = (id: string | undefined) =>
    setMine((current) =>
      current && id ? { ...current, own: new Set(current.own).add(id) } : current,
    );

  // Newest first, the newest three shown (owner, 2026-12-17), as in the visitors' thread. The
  // disclosure is uncontrolled: once a reader opens it, it stays open while their own new
  // comment, reply or edit arrives with the refreshed page.
  const { shown, rest } = arrangeThreads(comments);
  const canWrite = enabled && mine?.signedIn === true;

  const ctx: ThreadContext = {
    workId,
    labels,
    mine,
    pending,
    editing,
    replying,
    reporting,
    canWrite,
    setEditing,
    setReplying,
    setReporting,
    setMine,
    setNotice,
    run,
    remove,
    addOwn,
  };
  const item = (comment: ThreadComment, isReply: boolean) => (
    <Comment ctx={ctx} comment={comment} isReply={isReply} />
  );

  // The writing controls come before the comments (owner, 2026-12-17).
  return (
    <div data-testid="comments" data-ready={mine ? "" : undefined} className="comment-thread">
      {!enabled ? (
        <p className="text-ink-muted">{labels.closed}</p>
      ) : canWrite ? (
        <section aria-label={labels.write} data-testid="comment-compose">
          <CommentForm
            labels={labels}
            heading={labels.write}
            submit={labels.post}
            pending={pending}
            resetOnSuccess
            onSubmit={(body, website, reset) =>
              run(
                () => postComment({ workId, body, website }),
                (result) => {
                  addOwn(result.id);
                  reset();
                },
              )
            }
          />
        </section>
      ) : mine && !mine.signedIn ? (
        <button
          type="button"
          className="comment-start"
          popoverTarget={GUEST_PROMPT_ID}
          aria-haspopup="dialog"
        >
          {labels.write}
        </button>
      ) : (
        // While the reader's state loads: the field's space, so the list does not move.
        <div className="comment-start-placeholder" aria-hidden="true" />
      )}
      <p
        ref={statusRef}
        tabIndex={-1}
        role="status"
        className="min-h-6 text-sm font-medium focus:outline-none"
        data-testid="comment-status"
      >
        {connection ? (
          labels.connection[connection]
        ) : error ? (
          <span className="text-danger">{labels.errors[error]}</span>
        ) : (
          notice
        )}
      </p>
      {confirmDialog}
      {shown.length === 0 ? <p className="text-ink-muted">{labels.empty}</p> : null}
      <ThreadList threads={shown} item={item} />
      {rest.length > 0 ? (
        <details className="comments-more" data-testid="comments-more">
          <summary className="comments-more-toggle">{labels.showAll}</summary>
          <ThreadList threads={rest} item={item} />
        </details>
      ) : null}
    </div>
  );
}

function Comment({
  ctx,
  comment,
  isReply,
}: {
  ctx: ThreadContext;
  comment: ThreadComment;
  isReply: boolean;
}) {
  const {
    workId,
    labels,
    mine,
    pending,
    editing,
    replying,
    reporting,
    canWrite,
    setEditing,
    setReplying,
    setReporting,
    setMine,
    setNotice,
    run,
    remove,
    addOwn,
  } = ctx;
  const own = mine?.own.has(comment.id) ?? false;
  return (
    <article
      className="comment"
      data-testid="comment"
      data-own={own ? "" : undefined}
      aria-labelledby={`comment-${comment.id}`}
    >
      <header className="comment-by">
        <Avatar
          src={comment.avatar && `/api/avatar/${comment.avatar}`}
          initial={comment.initial}
          size="small"
        />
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
      {editing === comment.id ? (
        <CommentForm
          labels={labels}
          initial={comment.body}
          submit={labels.save}
          pending={pending}
          onCancel={() => setEditing(null)}
          onSubmit={(body) =>
            run(
              () => editComment({ workId, commentId: comment.id, body }),
              () => setEditing(null),
            )
          }
        />
      ) : (
        <p
          className="whitespace-pre-wrap break-words"
          lang={commentLang(comment.body)}
          data-testid="comment-body"
        >
          {comment.body}
        </p>
      )}
      {mine?.signedIn && editing !== comment.id ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {own ? (
            <>
              <button type="button" className={quiet} onClick={() => setEditing(comment.id)}>
                {labels.edit}
              </button>
              <button
                type="button"
                className={quiet}
                disabled={pending}
                onClick={() => void remove(comment.id)}
              >
                {labels.remove}
              </button>
            </>
          ) : mine.reported.has(comment.id) ? (
            <span className="text-sm text-ink-muted">{labels.reported}</span>
          ) : (
            <button type="button" className={quiet} onClick={() => setReporting(comment.id)}>
              {labels.report}
            </button>
          )}
          {!isReply && canWrite ? (
            <button type="button" className={quiet} onClick={() => setReplying(comment.id)}>
              {labels.reply}
            </button>
          ) : null}
        </div>
      ) : null}
      {reporting === comment.id ? (
        <ReportForm
          labels={labels}
          pending={pending}
          onCancel={() => setReporting(null)}
          onSubmit={(reason) =>
            run(
              () => reportComment({ workId, commentId: comment.id, reason }),
              () => {
                setReporting(null);
                setMine((current) =>
                  current
                    ? { ...current, reported: new Set(current.reported).add(comment.id) }
                    : current,
                );
                setNotice(labels.reported);
              },
            )
          }
        />
      ) : null}
      {replying === comment.id ? (
        <CommentForm
          labels={labels}
          submit={labels.post}
          pending={pending}
          onCancel={() => setReplying(null)}
          onSubmit={(body, website) =>
            run(
              () => postComment({ workId, parentId: comment.id, body, website }),
              (result) => {
                setReplying(null);
                addOwn(result.id);
              },
            )
          }
        />
      ) : null}
    </article>
  );
}

type ThreadContext = {
  workId: string;
  labels: CommentLabels;
  mine: Mine | null;
  pending: boolean;
  editing: string | null;
  replying: string | null;
  reporting: string | null;
  canWrite: boolean;
  setEditing: (id: string | null) => void;
  setReplying: (id: string | null) => void;
  setReporting: (id: string | null) => void;
  setMine: React.Dispatch<React.SetStateAction<Mine | null>>;
  setNotice: (notice: string | null) => void;
  run: (
    action: () => Promise<CommentResult>,
    then: (result: CommentResult & { ok: true }) => void,
  ) => void;
  remove: (commentId: string) => Promise<void>;
  addOwn: (id: string | undefined) => void;
};

function CommentForm({
  labels,
  heading,
  initial = "",
  submit,
  pending,
  resetOnSuccess = false,
  onSubmit,
  onCancel,
}: {
  labels: CommentLabels;
  heading?: string;
  initial?: string;
  submit: string;
  pending: boolean;
  resetOnSuccess?: boolean;
  onSubmit: (body: string, website: string, reset: () => void) => void;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [website, setWebsite] = useState("");
  const id = useId();
  return (
    <form
      className="relative space-y-3"
      data-testid="comment-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(body, website, () => {
          // Only what was sent goes: anything typed while it was being posted stays.
          if (resetOnSuccess) setBody((now) => (now === body ? "" : now));
        });
      }}
    >
      <label className="block" htmlFor={id}>
        <span className="text-sm font-medium">{heading ?? labels.write}</span>
      </label>
      <textarea
        id={id}
        className={`${field} min-h-32`}
        name="body"
        required
        maxLength={COMMENT_MAX}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        aria-describedby={`${id}-limit`}
      />
      <p id={`${id}-limit`} className="text-sm text-ink-muted">
        {labels.limit}
      </p>
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          {labels.website}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className={primary} disabled={pending || body.trim() === ""}>
          {pending ? labels.posting : submit}
        </button>
        {onCancel ? (
          <button type="button" className={quiet} onClick={onCancel}>
            {labels.cancel}
          </button>
        ) : null}
      </div>
    </form>
  );
}

function ReportForm({
  labels,
  pending,
  onSubmit,
  onCancel,
}: {
  labels: CommentLabels;
  pending: boolean;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const id = useId();
  return (
    <form
      className="space-y-3"
      data-testid="report-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(reason);
      }}
    >
      <label className="block" htmlFor={id}>
        <span className="text-sm font-medium">{labels.reportReason}</span>
      </label>
      <input
        id={id}
        className={field}
        type="text"
        required
        maxLength={500}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className={primary} disabled={pending || reason.trim() === ""}>
          {labels.reportSend}
        </button>
        <button type="button" className={quiet} onClick={onCancel}>
          {labels.cancel}
        </button>
      </div>
    </form>
  );
}
