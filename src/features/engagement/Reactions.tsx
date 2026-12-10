import { getTranslations } from "next-intl/server";
import { getReactionCounts } from "./queries";
import { ReactionBar } from "./ReactionBar";
import { emptyCounts, REACTION_KINDS, type ReactionKind } from "./schema";

/** The reactions of a published work (Phase 5 C3): cached totals plus the reader's island. */
export async function Reactions({
  workId,
  slug,
  locale,
}: {
  workId: string;
  slug: string;
  locale: "ne" | "en";
}) {
  const t = await getTranslations({ locale, namespace: "Reactions" });
  // A failed read hides nothing but the totals; the work itself still shows.
  const counts = await getReactionCounts(workId).catch(() => emptyCounts());
  const next = encodeURIComponent(`/${locale}/works/${slug}`);
  return (
    <section aria-labelledby="reactions-heading" className="border-t border-parchment py-8">
      <h2 id="reactions-heading" className="smallcaps font-body text-base text-sepia-text">
        {t("title")}
      </h2>
      <div className="mt-4">
        <ReactionBar
          workId={workId}
          counts={counts}
          locale={locale}
          signInHref={`/${locale}/account/sign-in?next=${next}`}
          labels={{
            kinds: Object.fromEntries(REACTION_KINDS.map((kind) => [kind, t(kind)])) as Record<
              ReactionKind,
              string
            >,
            signIn: t("signIn"),
            rateLimited: t("rateLimited"),
            failed: t("failed"),
          }}
        />
      </div>
    </section>
  );
}
