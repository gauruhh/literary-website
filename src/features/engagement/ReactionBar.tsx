"use client";

import { useEffect, useState, useTransition } from "react";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { myReactions, toggleReaction, type MyReactions, type ToggleResult } from "./actions";
import { REACTION_KINDS, type ReactionCounts, type ReactionKind } from "./schema";

/*
 * Reactions island (Phase 5 C3). The totals arrive with the cached page; the reader's own
 * reactions are asked for after hydration, so no personal data is ever in the shared HTML.
 * Signed-out readers see the totals and a link to sign in. Strings come as props.
 */

export type ReactionLabels = {
  kinds: Record<ReactionKind, string>;
  signIn: string;
  rateLimited: string;
  failed: string;
};

type Mine = { signedIn: boolean; kinds: Set<ReactionKind> } | null;

const chip =
  "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text " +
  "disabled:cursor-default";

export function ReactionBar({
  workId,
  counts: initialCounts,
  locale,
  signInHref,
  labels,
}: {
  workId: string;
  counts: ReactionCounts;
  locale: string;
  signInHref: string;
  labels: ReactionLabels;
}) {
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState<Mine>(null);
  const [error, setError] = useState<(ToggleResult & { ok: false }) | null>(null);
  const [pending, startTransition] = useTransition();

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
    setError(null);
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
  return (
    <div data-testid="reactions" data-ready={ready ? "" : undefined}>
      <ul className="flex flex-wrap gap-2">
        {REACTION_KINDS.map((kind) => {
          const pressed = mine?.kinds.has(kind) ?? false;
          return (
            <li key={kind}>
              <button
                type="button"
                className={`${chip} ${pressed ? "border-ink bg-surface font-medium" : "border-parchment"}`}
                aria-pressed={mine?.signedIn ? pressed : undefined}
                disabled={!mine?.signedIn || pending}
                onClick={() => toggle(kind)}
                data-kind={kind}
              >
                <span>{labels.kinds[kind]}</span>
                <span className="tabular-nums text-ink-muted" data-testid={`count-${kind}`}>
                  {toLocaleDigits(counts[kind], locale)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {ready && !mine.signedIn ? (
        <p className="mt-3 text-sm">
          <a href={signInHref} className="inline-flex min-h-6 items-center underline">
            {labels.signIn}
          </a>
        </p>
      ) : null}
      <p role="status" className="mt-2 min-h-6 text-sm text-danger" data-testid="reaction-error">
        {error ? (error.error === "rateLimited" ? labels.rateLimited : labels.failed) : null}
      </p>
    </div>
  );
}
