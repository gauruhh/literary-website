import { getTranslations } from "next-intl/server";
import { getReactionCounts, getReadableReactionCounts } from "./queries";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import { ReactionsIsland } from "./ReactionsIsland";
import { reactionChip } from "./styles";
import { emptyCounts, REACTION_EMOJI, REACTION_KINDS, type ReactionKind } from "./schema";
import { GUEST_PROMPT_ID } from "@/features/reading/guest";

/** The reactions of a published work (Phase 5 C3): cached totals plus the reader's island. */
export async function Reactions({
  workId,
  locale,
  perRequest = false,
}: {
  workId: string;
  locale: "ne" | "en";
  /** C7: a protected work's totals, read with the reader's session and never cached. */
  perRequest?: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "Reactions" });
  // A failed read hides nothing but the totals; the work itself still shows.
  const counts = await (
    perRequest ? getReadableReactionCounts(workId) : getReactionCounts(workId)
  ).catch(() => emptyCounts());
  const labels = {
    kinds: Object.fromEntries(REACTION_KINDS.map((kind) => [kind, t(kind)])) as Record<
      ReactionKind,
      string
    >,
    rateLimited: t("rateLimited"),
    failed: t("failed"),
    connection: await connectionLabels(locale),
  };
  return (
    <section aria-labelledby="reactions-heading" className="reactions">
      <h2 id="reactions-heading" className="smallcaps reactions-heading">
        {t("title")}
      </h2>
      <ReactionsIsland workId={workId} counts={counts} locale={locale} labels={labels}>
        {/* What visitors get: the totals; trying to react opens the guest prompt (a native
            popover, no script of its own). */}
        <div data-testid="reactions" data-ready="">
          <ul className="reaction-list">
            {REACTION_KINDS.map((kind) => (
              <li key={kind}>
                <button
                  type="button"
                  className={reactionChip}
                  popoverTarget={GUEST_PROMPT_ID}
                  aria-haspopup="dialog"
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
        </div>
      </ReactionsIsland>
    </section>
  );
}
