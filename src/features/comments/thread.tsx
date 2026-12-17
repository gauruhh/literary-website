import type { ReactNode } from "react";
import type { ThreadComment } from "./CommentThread";

/**
 * How a work's comments are arranged (owner, 2026-12-17, before P7-5 Batch C): threads newest
 * first, each reply under its comment and oldest first; the newest three threads are shown and
 * the rest wait behind "Show all comments". Shared by the visitors' server-rendered thread and
 * the readers' island, so both show the same order.
 */

/** Threads shown before "Show all comments". */
export const SHOWN_THREADS = 3;

type Node = { id: string; parentId: string | null };

export type Thread<T extends Node> = { comment: T; replies: T[] };

/**
 * `comments` must be newest first (as `queries.ts` returns them). A reply whose comment is not
 * public (hidden or held by the author) is shown as a thread of its own, as before.
 */
export function arrangeThreads<T extends Node>(
  comments: readonly T[],
): { shown: Thread<T>[]; rest: Thread<T>[] } {
  const ids = new Set(comments.map((comment) => comment.id));
  const threads = comments
    .filter((comment) => !comment.parentId || !ids.has(comment.parentId))
    .map((comment) => ({
      comment,
      replies: comments.filter((reply) => reply.parentId === comment.id).reverse(),
    }));
  return { shown: threads.slice(0, SHOWN_THREADS), rest: threads.slice(SHOWN_THREADS) };
}

/** One list of threads, each comment followed by its replies (shared with the readers' island). */
export function ThreadList({
  threads,
  item,
}: {
  threads: readonly { comment: ThreadComment; replies: readonly ThreadComment[] }[];
  item: (comment: ThreadComment, isReply: boolean) => ReactNode;
}) {
  if (threads.length === 0) return null;
  return (
    <ol className="comment-list" data-testid="comment-list">
      {threads.map(({ comment, replies }) => (
        <li key={comment.id} className="comment-item" data-testid="comment-thread">
          {item(comment, false)}
          {replies.length > 0 ? (
            <ol className="comment-replies">
              {replies.map((reply) => (
                <li key={reply.id}>{item(reply, true)}</li>
              ))}
            </ol>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
