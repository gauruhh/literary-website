"use client";

import { useEffect, useRef, useState } from "react";
import { reactionState, setReaction, type ReactionResult } from "./actions";
import { replaceIn, type ReactionCounts, type ReactionKind } from "./kinds";

/*
 * The reader's one reaction to a work. What the server last confirmed and what the reader wishes
 * are kept apart: the page shows the wish at once, and a refused one simply falls away. Requests
 * go one at a time and only the latest wish is sent, so quick presses can never arrive in the
 * wrong order. Every answer carries the totals read after it.
 */

type Confirmed = { signedIn: boolean; kinds: ReactionKind[]; counts: ReactionCounts };
export type ReactionError = "rateLimited" | "failed";

export function useReaction({
  workId,
  counts,
  guard,
  onSignedOut,
}: {
  workId: string;
  counts: ReactionCounts;
  /** False when the browser is offline (it says so itself). */
  guard: () => boolean;
  onSignedOut: () => void;
}) {
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);
  const [wish, setWish] = useState<{ kind: ReactionKind | null } | null>(null);
  const [error, setError] = useState<ReactionError | null>(null);
  const latest = useRef<{ kind: ReactionKind | null } | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    let live = true;
    const show = (state: Omit<Confirmed, "counts"> & { counts: ReactionCounts | null }) => {
      if (live) setConfirmed({ ...state, counts: state.counts ?? counts });
    };
    reactionState(workId)
      .then(show)
      .catch(() => show({ signedIn: false, kinds: [], counts: null }));
    return () => {
      live = false;
    };
    // The page's own totals are only the starting point: later ones come with each answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workId]);

  const kinds = wish ? (wish.kind ? [wish.kind] : []) : (confirmed?.kinds ?? []);
  const active = kinds[0] ?? null;
  const shown = confirmed ? replaceIn(confirmed.counts, confirmed.kinds, kinds) : counts;

  async function send() {
    sending.current = true;
    while (latest.current) {
      const asked = latest.current;
      const result = await setReaction({ workId, kind: asked.kind }).catch((): ReactionResult => ({
        ok: false,
        error: "failed",
      }));
      if (result.ok) {
        setConfirmed((now) => ({
          signedIn: true,
          kinds: result.kinds,
          // Without fresh totals: the ones known, with the reader's change.
          counts: result.counts ?? replaceIn(now?.counts ?? counts, now?.kinds ?? [], result.kinds),
        }));
        if (latest.current !== asked) continue;
      } else if (result.error === "signIn") {
        setConfirmed((now) => ({ signedIn: false, kinds: [], counts: now?.counts ?? counts }));
        onSignedOut();
      } else {
        if (latest.current !== asked) continue;
        setError(result.error);
        // The request may have arrived although its answer did not: show what is stored.
        const stored = await reactionState(workId).catch(() => null);
        if (stored?.signedIn) {
          setConfirmed((now) => ({ ...stored, counts: stored.counts ?? now?.counts ?? counts }));
        }
        if (latest.current !== asked) continue;
      }
      latest.current = null;
      setWish(null);
    }
    sending.current = false;
  }

  /** Makes this the reader's reaction; the active one again takes it back. */
  function choose(kind: ReactionKind) {
    if (!confirmed?.signedIn) return;
    setError(null);
    if (!guard()) return;
    // The latest wish, also when two presses come before the page is drawn again.
    const now = latest.current ? latest.current.kind : (confirmed.kinds[0] ?? null);
    const next = { kind: now === kind ? null : kind };
    latest.current = next;
    setWish(next);
    if (!sending.current) void send();
  }

  return {
    ready: confirmed !== null,
    signedIn: confirmed?.signedIn ?? false,
    active,
    counts: shown,
    error,
    choose,
  };
}
