"use client";

import { useId, useRef, useState } from "react";
import { Glyph } from "@/components/ui/Glyph";
import { bubble } from "@/components/ui/icon-paths";
import {
  CommentThread,
  OpenAccount,
  type CommentLabels,
  type ThreadComment,
} from "@/features/comments/CommentThread";
import { GUEST_PROMPT_ID } from "@/features/reading/guest";
import { useConnection } from "@/lib/react/use-connection";
import { EngagementSummary } from "./EngagementSummary";
import type { ReactionCounts } from "./kinds";
import { ReactionControl, type ReactionControlLabels } from "./ReactionControl";
import type { ReactionList, ReactionListLabels } from "./ReactionList";
import { useReaction, type ReactionError } from "./use-reaction";

/*
 * Reactions and comments for a signed-in reader (the owner's approved pictures, 2026-12-27). The
 * totals and the public comments arrive with the page; the reader's own reaction and comments
 * are asked for after hydration, so nothing personal is ever in the shared HTML.
 */

export type EngagementLabels = ReactionControlLabels &
  ReactionListLabels &
  Record<ReactionError, string> & {
    reactions: string;
    comment: string;
    /** Before reacting: who can see the name and picture. */
    notice: string;
    comments: CommentLabels;
  };

const openPrompt = () => document.getElementById(GUEST_PROMPT_ID)?.showPopover?.();

export function ReaderEngagement({
  workId,
  locale,
  counts,
  comments,
  labels,
}: {
  workId: string;
  locale: string;
  counts: ReactionCounts;
  /** Null when the comments could not be read; the reactions still work. */
  comments: { enabled: boolean; total: string | null; list: ThreadComment[] } | null;
  labels: EngagementLabels;
}) {
  const { connection, guard } = useConnection();
  const noticeId = useId();
  const reaction = useReaction({ workId, counts, guard, onSignedOut: openPrompt });
  const field = useRef<HTMLTextAreaElement>(null);
  /** Comment was pressed before the reader's field was there: it takes the focus when it comes. */
  const wanted = useRef(false);
  const guest = reaction.ready && !reaction.signedIn;
  /** Who reacted: its own piece of script, fetched when the list is first opened. */
  const [People, setPeople] = useState<typeof ReactionList | null>(null);
  const [peopleFailed, setPeopleFailed] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  async function openPeople() {
    setPeopleFailed(false);
    if (guest) return openPrompt();
    if (!guard()) return;
    const list = await import("./ReactionList").catch(() => null);
    if (list) setPeople(() => list.ReactionList);
    else setPeopleFailed(true);
  }

  return (
    <>
      <EngagementSummary
        counts={reaction.counts}
        comments={comments?.total ?? null}
        locale={locale}
        labels={labels}
        buttonRef={opener}
        button={{ onClick: () => void openPeople() }}
      />
      {People ? (
        <People
          workId={workId}
          locale={locale}
          counts={reaction.counts}
          labels={labels}
          openerRef={opener}
          onClose={() => setPeople(null)}
          onSignedOut={openPrompt}
        />
      ) : null}
      <div className="engage-bar" data-testid="engagement-toolbar">
        <ReactionControl
          active={reaction.active}
          ready={reaction.ready}
          guest={guest}
          labels={labels}
          onChoose={reaction.choose}
          noticeId={noticeId}
        />
        {comments?.enabled ? (
          <div className="engage-half">
            <button
              type="button"
              className="engage-button engage-comment"
              data-testid="comment-button"
              onClick={() => {
                if (field.current) field.current.focus();
                else if (guest) openPrompt();
                else wanted.current = true;
              }}
            >
              <span className="engage-face">
                <Glyph d={bubble} className="engage-icon" />
                <span className="engage-label">{labels.comment}</span>
              </span>
            </button>
          </div>
        ) : null}
      </div>
      <p
        role="status"
        className="reaction-error"
        data-kind={connection ?? (reaction.late && !reaction.error ? "late" : undefined)}
        data-testid="reaction-error"
      >
        {connection ? (
          labels.comments.connection[connection]
        ) : reaction.error ? (
          <>
            {labels[reaction.error]}
            <OpenAccount error={reaction.error} locale={locale} labels={labels.comments} />
          </>
        ) : peopleFailed ? (
          labels.listFailed
        ) : reaction.late ? (
          labels.comments.removedLate
        ) : null}
      </p>
      {reaction.signedIn ? (
        <p id={noticeId} className="engage-notice" data-testid="reaction-notice">
          {labels.notice}
        </p>
      ) : null}
      {comments ? (
        <CommentThread
          workId={workId}
          locale={locale}
          enabled={comments.enabled}
          comments={comments.list}
          labels={labels.comments}
          fieldRef={field}
          wantedRef={wanted}
        />
      ) : null}
    </>
  );
}
