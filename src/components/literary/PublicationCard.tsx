import type { PublicationSummary } from "@/lib/content/types";
import { Link } from "@/i18n/navigation";
import { FormLabel } from "./FormLabel";
import { PublicationMeta } from "./PublicationMeta";
import { VerseBlock } from "./VerseBlock";

export type PublicationCardVariant = "lead" | "feature" | "entry";

type PublicationCardProps = {
  work: PublicationSummary;
  variant?: PublicationCardVariant;
  headingLevel?: 2 | 3;
  showForm?: boolean;
};

const styles: Record<
  PublicationCardVariant,
  { title: string; opening: string; verseLines: number; proseClamp: string }
> = {
  lead: {
    title: "text-[clamp(2.4rem,1.6rem+3.4vw,4.5rem)] leading-[1.05]",
    opening: "text-[1.2em] leading-relaxed",
    verseLines: 6,
    proseClamp: "line-clamp-5",
  },
  feature: {
    title: "text-[clamp(1.6rem,1.3rem+1.2vw,2.25rem)]",
    opening: "",
    verseLines: 4,
    proseClamp: "line-clamp-3",
  },
  entry: {
    title: "text-[1.6rem]",
    opening: "text-[0.95em]",
    verseLines: 3,
    proseClamp: "line-clamp-2",
  },
};

/**
 * The basic unit of the catalogue: form label, title, the opening of the work, and quiet
 * metadata. The text of the work leads; there is no author photo or decorative chrome.
 */
export function PublicationCard({
  work,
  variant = "entry",
  headingLevel = 3,
  showForm = true,
}: PublicationCardProps) {
  const style = styles[variant];
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const isVerse = work.form === "poetry";

  const title = work.href ? (
    <Link href={work.href} className="no-underline hover:underline">
      {work.title}
    </Link>
  ) : (
    work.title
  );

  return (
    <article className="group" data-testid="publication-card">
      {showForm && <FormLabel form={work.form} className="mb-2" />}
      {/* A title longer than a narrow screen wraps at the edge instead of widening the page
          (reflow at 320 px); the text itself is unchanged and nothing is hyphenated. */}
      <Heading lang={work.lang} className={`break-words text-ink ${style.title}`}>
        {title}
      </Heading>

      <div className={`mt-4 text-ink ${style.opening}`}>
        {isVerse ? (
          <VerseBlock lang={work.lang} stanzas={[work.opening.slice(0, style.verseLines)]} />
        ) : (
          <p
            lang={work.lang}
            className={`${style.proseClamp} ${
              // Drop caps suit Latin only; Devanagari conjuncts and matras break under ::first-letter.
              variant === "lead" && work.lang === "en"
                ? "first-letter:float-left first-letter:mt-1 first-letter:me-2 first-letter:font-display first-letter:text-[3.4em] first-letter:leading-[0.8] first-letter:text-sepia"
                : ""
            }`}
          >
            {work.opening.join(" ")}
          </p>
        )}
      </div>

      <PublicationMeta work={work} className="mt-4" />
    </article>
  );
}
