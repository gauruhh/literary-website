"use client";

import { useEffect, useState, useTransition } from "react";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { useConnection, type ConnectionLabels } from "@/lib/react/use-connection";
import { myReactions, toggleReaction, type MyReactions, type ToggleResult } from "./actions";
import { REACTION_EMOJI, REACTION_KINDS, type ReactionCounts, type ReactionKind } from "./schema";
import { GUEST_PROMPT_ID } from "@/features/reading/guest";
import { reactionChip } from "./styles";

/*
 * Reactions island (Phase 5 C3). The totals arrive with the cached page; the reader's own
 * reactions are asked for after hydration, so no personal data is ever in the shared HTML.
 * Signed-out readers see the totals; trying to react opens the page's guest prompt (P7-5).
 * Each reaction is its emoji and count, named by its label (D4). Strings come as props.
 */

export type ReactionLabels = {
  kinds: Record<ReactionKind, string>;
  rateLimited: string;
  failed: string;
  connection: ConnectionLabels;
};

type Mine = { signedIn: boolean; kinds: Set<ReactionKind> } | null;

export function ReactionBar({
  workId,
  counts: initialCounts,
  locale,
  labels,
}: {
  workId: string;
  counts: ReactionCounts;
  locale: string;
  labels: ReactionLabels;
}) {
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState<Mine>(null);
  const [error, setError] = useState<(ToggleResult & { ok: false }) | null>(null);
  const [pending, startTransition] = useTransition();
  const { connection, guard } = useConnection();

  useEffect(() => {
    let live = true;
    // No Supabase session cookie: a visitor, so no request at all. (Only a shortcut: the
    // server decides who is signed in, for every action.)
    const signedOut: MyReactions = { signedIn: false, kinds: [] };
    const load = /(?:^|;\s*)sb-[^=]*-auth-token/.test(document.cookie)
      ? myReactions(workId)
      : Promise.resolve(signedOut);
    load
      .then((result) => {
        if (live) setMine({ signedIn: result.signedIn, kinds: new Set(result.kinds) });
      })
      .catch(() => {
        if (live) setMine({ signedIn: false, kinds: new Set() });
      });
    return () => {
      live = false;
    };
  }, [workId]);

  function toggle(kind: ReactionKind) {
    if (!mine?.signedIn) return;
    setError(null);
    // Offline: the reaction stays as it is, and the line below says why.
    if (!guard()) return;
    const on = !mine.kinds.has(kind);
    const apply = (add: boolean) => {
      setMine((current) => {
        if (!current) return current;
        const kinds = new Set(current.kinds);
        if (add) kinds.add(kind);
        else kinds.delete(kind);
        return { ...current, kinds };
      });
      setCounts((current) => ({ ...current, [kind]: Math.max(0, current[kind] + (add ? 1 : -1)) }));
    };
    apply(on);
    startTransition(async () => {
      const result = await toggleReaction({ workId, kind, on }).catch((): ToggleResult => ({
        ok: false,
        error: "failed",
      }));
      if (!result.ok) {
        apply(!on);
        if (result.error === "signIn") setMine({ signedIn: false, kinds: new Set() });
        else setError(result);
      }
    });
  }

  const ready = mine !== null;
  const guest = ready && !mine.signedIn;
  return (
    <div data-testid="reactions" data-ready={ready ? "" : undefined}>
      <ul className="reaction-list">
        {REACTION_KINDS.map((kind) => (
          <li key={kind}>
            <button
              type="button"
              className={reactionChip}
              aria-pressed={mine?.signedIn ? mine.kinds.has(kind) : undefined}
              disabled={!ready || pending}
              onClick={guest ? undefined : () => toggle(kind)}
              popoverTarget={guest ? GUEST_PROMPT_ID : undefined}
              aria-haspopup={guest ? "dialog" : undefined}
              title={labels.kinds[kind]}
              data-kind={kind}
            >
              <span className="sr-only">{labels.kinds[kind]}</span>
              {/* Spaces keep the label and the count apart in the accessible name. */}{" "}
              <span className="reaction-emoji" aria-hidden="true">
                {REACTION_EMOJI[kind]}
              </span>{" "}
              <span className="reaction-count" data-testid={`count-${kind}`}>
                {toLocaleDigits(counts[kind], locale)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p
        role="status"
        className="reaction-error"
        data-kind={connection ?? undefined}
        data-testid="reaction-error"
      >
        {connection
          ? labels.connection[connection]
          : error
            ? error.error === "rateLimited"
              ? labels.rateLimited
              : labels.failed
            : null}
      </p>
    </div>
  );
}
