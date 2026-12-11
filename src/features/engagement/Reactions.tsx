import { getTranslations } from "next-intl/server";
import { getReactionCounts, getReadableReactionCounts } from "./queries";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { ReactionsIsland } from "./ReactionsIsland";
import { reactionChip } from "./styles";
import { emptyCounts, REACTION_KINDS, type ReactionKind } from "./schema";

/** The reactions of a published work (Phase 5 C3): cached totals plus the reader's island. */
export async function Reactions({
  workId,
  slug,
  locale,
  perRequest = false,
}: {
  workId: string;
  slug: string;
  locale: "ne" | "en";
  /** C7: a protected work's totals, read with the reader's session and never cached. */
  perRequest?: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "Reactions" });
  // A failed read hides nothing but the totals; the work itself still shows.
  const counts = await (
    perRequest ? getReadableReactionCounts(workId) : getReactionCounts(workId)
  ).catch(() => emptyCounts());
  const next = encodeURIComponent(
    perRequest ? `/${locale}/account/read/${slug}` : `/${locale}/works/${slug}`,
  );
  const signInHref = `/${locale}/account/sign-in?next=${next}`;
  const labels = {
    kinds: Object.fromEntries(REACTION_KINDS.map((kind) => [kind, t(kind)])) as Record<
      ReactionKind,
      string
    >,
    signIn: t("signIn"),
    rateLimited: t("rateLimited"),
    failed: t("failed"),
  };
  return (
    <section aria-labelledby="reactions-heading" className="border-t border-parchment py-8">
      <h2 id="reactions-heading" className="smallcaps font-body text-base text-sepia-text">
        {t("title")}
      </h2>
      <div className="mt-4">
        <ReactionsIsland
          workId={workId}
          counts={counts}
          locale={locale}
          signInHref={signInHref}
          labels={labels}
        >
          {/* What visitors get: the totals and a way to sign in, with no script of its own. */}
          <div data-testid="reactions" data-ready="">
            <ul className="flex flex-wrap gap-2">
              {REACTION_KINDS.map((kind) => (
                <li key={kind}>
                  <button
                    type="button"
                    className={`${reactionChip} border-parchment`}
                    disabled
                    data-kind={kind}
                  >
                    <span>{labels.kinds[kind]}</span>
                    <span className="tabular-nums text-ink-muted" data-testid={`count-${kind}`}>
                      {toLocaleDigits(counts[kind], locale)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm">
              <a href={signInHref} className="inline-flex min-h-6 items-center underline">
                {labels.signIn}
              </a>
            </p>
          </div>
        </ReactionsIsland>
      </div>
    </section>
  );
}
