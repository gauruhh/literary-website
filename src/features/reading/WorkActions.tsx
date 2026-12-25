import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { PublishedWork } from "./queries";
import { ResumeLink } from "./ResumeLink";
import { textLang } from "./WorkText";

/**
 * The first action on a chaptered work's page (Phase 7 P7-5 F, STORY-01 to -03): "Start
 * reading". For a reader with a saved place, "Continue reading" takes exactly its place after
 * hydration and "Start from the beginning" appears beside or below it, in room that is always
 * reserved: nothing moves, and no script is added to the accepted resume link.
 *
 * "Start from the beginning" opens a text at #start, which keeps the saved place until the
 * reader scrolls there (RememberChapter); a manga opens at its first page (#p-1, Batch C).
 */
export async function WorkActions({
  work,
  basePath,
  locale,
  paged,
}: {
  work: PublishedWork;
  basePath: "/works" | "/account/read";
  locale: "ne" | "en";
  paged: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "Reading" });
  const first = `${basePath}/${work.slug}/${work.chapters[0]!.slug}`;
  return (
    <div className="work-actions" data-testid="work-actions">
      <ResumeLink
        workId={work.id}
        workSlug={work.slug}
        chapters={work.chapters}
        basePath={basePath}
        label={t("continueReading")}
        lang={textLang(work.lang)}
      />
      <Link href={first} className="button work-start" data-testid="start-reading">
        {t("startReading")}
        <Icon name="arrow" className="site-icon" />
      </Link>
      <Link
        href={`${first}${paged ? "#p-1" : "#start"}`}
        prefetch={false}
        className="text-link work-restart"
        data-testid="start-over"
      >
        {t("startOver")}
      </Link>
    </div>
  );
}
