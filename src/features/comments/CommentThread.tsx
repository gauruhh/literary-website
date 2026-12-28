"use client";

import { useEffect, useId, useRef, useState, useTransition, type RefObject } from "react";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { OwnAvatar } from "@/features/reader-auth/OwnAvatar";
import { toLocaleDigits } from "@/lib/i18n/digits";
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
import { isRefusal } from "@/lib/supabase/refused";
import { NEVER_SERIOUS, REPORT_MAX, type ReportCategory } from "./reports";
import { COMMENT_MAX, type CommentError } from "./text";
import { GUEST_PROMPT_ID } from "@/features/reading/guest";
import { CommentShell, ComposeInvitation } from "./CommentParts";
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
  /** Hidden for now: the sentence in its place; its words and name are not known here. */
  hidden?: string;
};

export type CommentLabels = {
  write: string;
  /** In the empty field: "Write a comment…". */
  placeholder: string;
  reply: string;
  post: string;
  postReply: string;
  posting: string;
  edit: string;
  save: string;
  cancel: string;
  remove: string;
  removeConfirm: string;
  removeConfirmText: string;
  removed: string;
  posted: string;
  report: string;
  reportReason: string;
  reportCategories: [ReportCategory, string][];
  reportSerious: string;
  reportWords: string;
  reportOther: string;
  /** After a refusal about the account itself. */
  openAccount: string;
  reportSend: string;
  reported: string;
  edited: string;
  closed: string;
  website: string;
  /** The rules, behind their own disclosure. */
  guidelines: string;
  limit: string;
  characters: string;
  /** "Show all comments" with the total, already in the page's digits. */
  showAll: string;
  errors: Record<CommentError, string>;
  connection: ConnectionLabels;
};

type Mine = {
  signedIn: boolean;
  own: Set<string>;
  reported: Set<string>;
  me: MyComments["me"];
};
/** Which form a message belongs to: a comment's own form, or null for the field at the top. */
type Place = string | null;

/** What a reader wrote when their session had ended; read back once, in the same tab. */
const draftKey = (workId: string) => `comment-draft:${workId}`;
function keepDraft(workId: string, body: string) {
  try {
    sessionStorage.setItem(draftKey(workId), body);
  } catch {
    // No storage: the words are still in the field.
  }
}
function takeDraft(workId: string) {
  try {
    const kept = sessionStorage.getItem(draftKey(workId));
    sessionStorage.removeItem(draftKey(workId));
    return kept;
  } catch {
    return null;
  }
}

export function CommentThread({
  workId,
  locale,
  enabled,
  comments,
  labels,
  fieldRef,
  wantedRef,
}: {
  workId: string;
  locale: string;
  enabled: boolean;
  comments: ThreadComment[];
  labels: CommentLabels;
  /** The field at the top, for the toolbar's Comment button. */
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  /** True when Comment was pressed before that field was there. */
  wantedRef: RefObject<boolean>;
}) {
  const [mine, setMine] = useState<Mine | null>(null);
  const [error, setError] = useState<CommentError | null>(null);
  const [place, setPlace] = useState<Place>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [replying, setReplying] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { connection, guard } = useConnection();
  const { confirm, confirmDialog } = useConfirm();
  const statusRef = useRef<HTMLParagraphElement>(null);
  /** At once, not after the next drawing: two quick presses must send one comment. */
  const sending = useRef(false);

  useEffect(() => {
    let live = true;
    const none: MyComments = {
      signedIn: false,
      own: [],
      reported: [],
      me: { initial: null, hasPicture: false },
    };
    myComments(workId)
      .catch(() => none)
      .then((result) => {
        if (!live) return;
        if (result.signedIn) setDraft(takeDraft(workId) ?? "");
        setMine({
          signedIn: result.signedIn,
          own: new Set(result.own),
          reported: new Set(result.reported),
          me: result.me,
        });
      });
    return () => {
      live = false;
    };
  }, [workId]);

  // From a notice or an email about a reply: open what holds it, go there, and take the focus.
  useEffect(() => {
    const target = /^#comment-[0-9a-f-]{36}$/.test(location.hash)
      ? document.getElementById(location.hash.slice(1))
      : null;
    if (!target) return;
    target.closest("details")?.setAttribute("open", "");
    target.scrollIntoView({ block: "center" });
    target.focus({ preventScroll: true });
  }, []);

  /**
   * Runs an action; on success applies `then`, otherwise shows the reader's message at the form
   * it belongs to. Whatever happens, what the reader wrote stays in its field.
   */
  const run: Run = (action, then, at = null, failed) => {
    if (sending.current) return;
    setError(null);
    setNotice(null);
    setPlace(at);
    if (!guard()) return;
    sending.current = true;
    startTransition(async () => {
      const result = await action().catch((): CommentResult => ({ ok: false, error: "failed" }));
      sending.current = false;
      if (result.ok) then(result);
      else {
        setError(result.error);
        failed?.(result.error);
        if (result.error === "signIn") document.getElementById(GUEST_PROMPT_ID)?.showPopover?.();
      }
    });
  };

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
      commentId,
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
  useEffect(() => {
    if (!canWrite || !wantedRef.current) return;
    wantedRef.current = false;
    fieldRef.current?.focus();
  }, [canWrite, fieldRef, wantedRef]);

  const message = connection ? (
    labels.connection[connection]
  ) : error ? (
    <>
      <span className="text-danger">{labels.errors[error]}</span>
      <OpenAccount error={error} locale={locale} labels={labels} />
    </>
  ) : null;

  const ctx: ThreadContext = {
    workId,
    locale,
    labels,
    mine,
    pending,
    editing,
    replying,
    reporting,
    canWrite,
    message,
    place,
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

  // The writing field comes before the comments (owner, 2026-12-17).
  return (
    <div data-testid="comments" data-ready={mine ? "" : undefined} className="comment-thread">
      {!enabled ? (
        <p className="comments-note">{labels.closed}</p>
      ) : canWrite ? (
        <section aria-label={labels.write} className="compose" data-testid="comment-compose">
          <OwnAvatar has={mine.me.hasPicture} initial={mine.me.initial} size="small" />
          <CommentForm
            labels={labels}
            locale={locale}
            initial={draft}
            submit={labels.post}
            pending={pending}
            compact
            field={fieldRef}
            onSubmit={(body, website, done) =>
              run(
                () => postComment({ workId, body, website }),
                (result) => {
                  addOwn(result.id);
                  setNotice(labels.posted);
                  // Closed again: the focus goes to the line that says it is posted.
                  if (done()) statusRef.current?.focus();
                },
                null,
                (reason) => {
                  if (reason === "signIn") keepDraft(workId, body);
                },
              )
            }
          />
        </section>
      ) : (
        // Signed out after all, or while the reader's state loads: the same space, so nothing moves.
        <ComposeInvitation
          labels={labels}
          disabled={!mine}
          onPress={() => {
            wantedRef.current = true;
          }}
        />
      )}
      <p
        ref={statusRef}
        tabIndex={-1}
        role="status"
        className="comment-status"
        data-testid="comment-status"
      >
        {place === null ? (message ?? notice) : notice}
      </p>
      {confirmDialog}
      {shown.length > 0 ? <ThreadList threads={shown} item={item} /> : null}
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
    locale,
    labels,
    mine,
    pending,
    editing,
    replying,
    reporting,
    canWrite,
    message,
    place,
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
  const actions = useRef<HTMLDivElement>(null);
  /** Closes a form of this comment; the focus returns to the button that opened it. */
  const close = (which: "edit" | "reply" | "report", shut: () => void) => {
    shut();
    requestAnimationFrame(() =>
      actions.current?.querySelector<HTMLElement>(`[data-act="${which}"]`)?.focus(),
    );
  };
  return (
    <CommentShell comment={comment} edited={labels.edited} own={own} body={editing !== comment.id}>
      {editing === comment.id ? (
        <CommentForm
          labels={labels}
          locale={locale}
          initial={comment.body}
          submit={labels.save}
          pending={pending}
          onCancel={() => close("edit", () => setEditing(null))}
          onSubmit={(body) =>
            run(
              () => editComment({ workId, commentId: comment.id, body }),
              () => close("edit", () => setEditing(null)),
              comment.id,
            )
          }
        />
      ) : null}
      {mine?.signedIn && editing !== comment.id ? (
        <div className="comment-actions" ref={actions}>
          {!isReply && canWrite ? (
            <button type="button" data-act="reply" onClick={() => setReplying(comment.id)}>
              {labels.reply}
            </button>
          ) : null}
          {own ? (
            <>
              <button type="button" data-act="edit" onClick={() => setEditing(comment.id)}>
                {labels.edit}
              </button>
              <button type="button" disabled={pending} onClick={() => void remove(comment.id)}>
                {labels.remove}
              </button>
            </>
          ) : mine.reported.has(comment.id) ? (
            <span>{labels.reported}</span>
          ) : (
            <button type="button" data-act="report" onClick={() => setReporting(comment.id)}>
              {labels.report}
            </button>
          )}
        </div>
      ) : null}
      {reporting === comment.id ? (
        <ReportForm
          labels={labels}
          pending={pending}
          onCancel={() => close("report", () => setReporting(null))}
          onSubmit={(report) =>
            run(
              () => reportComment({ workId, commentId: comment.id, ...report }),
              () => {
                setReporting(null);
                setMine((current) =>
                  current
                    ? { ...current, reported: new Set(current.reported).add(comment.id) }
                    : current,
                );
                setNotice(labels.reported);
              },
              comment.id,
            )
          }
        />
      ) : null}
      {replying === comment.id ? (
        <CommentForm
          labels={labels}
          locale={locale}
          submit={labels.postReply}
          pending={pending}
          onCancel={() => close("reply", () => setReplying(null))}
          onSubmit={(body, website) =>
            run(
              () => postComment({ workId, parentId: comment.id, body, website }),
              (result) => {
                close("reply", () => setReplying(null));
                addOwn(result.id);
                setNotice(labels.posted);
              },
              comment.id,
            )
          }
        />
      ) : null}
      {place === comment.id && message ? (
        <p role="alert" className="comment-problem" data-testid="comment-problem">
          {message}
        </p>
      ) : null}
    </CommentShell>
  );
}

type Run = (
  action: () => Promise<CommentResult>,
  then: (result: CommentResult & { ok: true }) => void,
  at?: Place,
  failed?: (reason: CommentError) => void,
) => void;

type ThreadContext = {
  workId: string;
  locale: string;
  labels: CommentLabels;
  mine: Mine | null;
  pending: boolean;
  editing: string | null;
  replying: string | null;
  reporting: string | null;
  canWrite: boolean;
  message: React.ReactNode;
  place: Place;
  setEditing: (id: string | null) => void;
  setReplying: (id: string | null) => void;
  setReporting: (id: string | null) => void;
  setMine: React.Dispatch<React.SetStateAction<Mine | null>>;
  setNotice: (notice: string | null) => void;
  run: Run;
  remove: (commentId: string) => Promise<void>;
  addOwn: (id: string | undefined) => void;
};

/**
 * Writing, changing or answering a comment. `compact` is the field at the top: one line until
 * the reader enters it, then a writing area with its controls; closed again only when the
 * comment is posted or cancelled.
 */
function CommentForm({
  labels,
  locale,
  initial = "",
  submit,
  pending,
  compact = false,
  field,
  onSubmit,
  onCancel,
}: {
  labels: CommentLabels;
  locale: string;
  initial?: string;
  submit: string;
  pending: boolean;
  compact?: boolean;
  field?: RefObject<HTMLTextAreaElement | null>;
  /** `done()` after success: empties and closes the field, unless something new was typed. */
  onSubmit: (body: string, website: string, done: () => boolean) => void;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [website, setWebsite] = useState("");
  const [open, setOpen] = useState(!compact || initial !== "");
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const own = useRef<HTMLTextAreaElement>(null);
  const area = field ?? own;

  // A form opened from a comment's button takes the focus.
  useEffect(() => {
    if (!compact) own.current?.focus();
  }, [compact]);
  // Opened near the bottom of the window: its buttons come into view too.
  useEffect(() => {
    if (open) form.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  return (
    <form
      ref={form}
      tabIndex={-1}
      className="comment-form"
      data-testid="comment-form"
      data-open={open ? "" : undefined}
      // Never the browser's own "Please fill out this field": Chromium also shows it when the
      // mouse only rests on an empty required field (owner, 2026-12-27). The button waits for
      // words, the server checks them, and every message stands beside the form.
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (body.trim() === "") return;
        onSubmit(body, website, () => {
          // Only what was sent goes: anything typed while it was being posted stays.
          if (area.current?.value !== body) return false;
          setBody("");
          setOpen(false);
          return true;
        });
      }}
    >
      <label className="sr-only" htmlFor={id}>
        {labels.write}
      </label>
      <textarea
        ref={area}
        id={id}
        className="comment-field"
        name="body"
        rows={open ? 4 : 1}
        maxLength={COMMENT_MAX}
        placeholder={labels.placeholder}
        value={body}
        onFocus={() => setOpen(true)}
        onChange={(event) => setBody(event.target.value)}
        aria-describedby={open ? `${id}-count` : undefined}
      />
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
      {open ? (
        <>
          <p id={`${id}-count`} className="comment-counter" data-testid="comment-counter">
            <span className="sr-only">{labels.characters}: </span>
            {toLocaleDigits(body.length.toLocaleString("en"), locale)} /{" "}
            {toLocaleDigits(COMMENT_MAX.toLocaleString("en"), locale)}
          </p>
          <div className="comment-buttons">
            <button type="submit" className="button" disabled={pending || body.trim() === ""}>
              {pending ? labels.posting : submit}
            </button>
            <button
              type="button"
              className="button button-quiet"
              onClick={() => {
                if (!compact) return onCancel?.();
                setBody("");
                setOpen(false);
                form.current?.focus({ preventScroll: true });
              }}
            >
              {labels.cancel}
            </button>
          </div>
          <details className="comment-rules">
            <summary>{labels.guidelines}</summary>
            <p>{labels.limit}</p>
          </details>
        </>
      ) : null}
    </form>
  );
}

/** Where a reader sees why their account may not take part, and what to do about it. */
export function OpenAccount({
  error,
  locale,
  labels,
}: {
  error: string;
  locale: string;
  labels: Pick<CommentLabels, "openAccount">;
}) {
  if (!isRefusal(error)) return null;
  const page = error === "terms" ? "terms" : "notifications";
  return (
    <>
      {" "}
      <a href={`/${locale}/account/${page}`}>{labels.openAccount}</a>
    </>
  );
}

type Report = { category: ReportCategory; serious: boolean; reason: string };

function ReportForm({
  labels,
  pending,
  onSubmit,
  onCancel,
}: {
  labels: CommentLabels;
  pending: boolean;
  onSubmit: (report: Report) => void;
  onCancel: () => void;
}) {
  const [report, setReport] = useState<{ category: ReportCategory | ""; reason: string }>({
    category: "",
    reason: "",
  });
  const [serious, setSerious] = useState(false);
  const id = useId();
  const field = useRef<HTMLSelectElement>(null);
  useEffect(() => field.current?.focus(), []);
  const { category, reason } = report;
  const mayBeSerious = category !== "" && !NEVER_SERIOUS.includes(category);
  const missing = category === "" || (category === "other" && reason.trim() === "");
  return (
    <form
      className="comment-form"
      data-open=""
      data-testid="report-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (category === "" || missing) return;
        onSubmit({ category, serious: serious && mayBeSerious, reason });
      }}
    >
      <label className="comment-form-label" htmlFor={id}>
        {labels.reportReason}
      </label>
      <div className="field-box field-select">
        <select
          ref={field}
          id={id}
          value={category}
          onChange={(event) =>
            setReport({ category: event.target.value as ReportCategory | "", reason })
          }
        >
          <option value="" disabled>
            –
          </option>
          {labels.reportCategories.map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {mayBeSerious ? (
        <label className="comment-serious">
          <input
            type="checkbox"
            checked={serious}
            onChange={(event) => setSerious(event.target.checked)}
          />
          <span>{labels.reportSerious}</span>
        </label>
      ) : null}
      <label className="comment-form-label" htmlFor={`${id}-words`}>
        {category === "other" ? labels.reportOther : labels.reportWords}
      </label>
      <textarea
        id={`${id}-words`}
        className="comment-field"
        rows={2}
        maxLength={REPORT_MAX}
        value={reason}
        onChange={(event) => setReport({ category, reason: event.target.value })}
      />
      <div className="comment-buttons">
        <button type="submit" className="button" disabled={pending || missing}>
          {labels.reportSend}
        </button>
        <button type="button" className="button button-quiet" onClick={onCancel}>
          {labels.cancel}
        </button>
      </div>
    </form>
  );
}
