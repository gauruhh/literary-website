import Link from "next/link";
import { docFigures, figureReady, type LiteraryDoc } from "@/lib/content/doc/model";
import type { FigureSources } from "@/lib/content/doc/render";
import type { FigureImage } from "@/features/media/queries";
import { ReadingHeader } from "@/features/reading/ReadingHeader";
import { WorkText } from "@/features/reading/WorkText";
import type { ActionState } from "./actions";
import { ActionButton } from "./forms";

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/**
 * The draft exactly as readers would see it, through the same renderer as the public pages.
 * Admin-only (the admin area is no-store and noindex; RLS returns drafts only to an aal2
 * admin). Publishing sends the version shown here: if the draft changes in the meantime the
 * database refuses, so what is published is always what was previewed.
 */
export function DraftPreview({
  backHref,
  backLabel,
  kind,
  lang,
  title,
  above,
  doc,
  version,
  savedAt,
  warning,
  action,
  fields,
  images = [],
}: {
  backHref: string;
  backLabel: string;
  kind: string;
  lang: string;
  title: string;
  above?: React.ReactNode;
  doc: LiteraryDoc;
  version: number;
  savedAt: string;
  warning?: string | undefined;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  /** FR-07: the images this work's figures may show (its own and shared ones). */
  images?: FigureImage[];
}) {
  const usable = new Map(images.map((image) => [image.id, image]));
  const figures: FigureSources = Object.fromEntries(
    images.map((image) => [image.id, image.copies]),
  );
  // The same checks, numbering and wording as the database's (migration 16), shown before
  // publishing; the database still decides.
  const figureProblems = docFigures(doc).flatMap((figure, index) => {
    const image = usable.get(figure.mediaId);
    if (!image) return [`Image ${index + 1} is not an image of this work.`];
    if (!figureReady(figure)) {
      return [
        figure.decorative
          ? `Image ${index + 1} is marked decorative, so its alternative text must be empty.`
          : `Image ${index + 1} needs alternative text, or must be marked decorative.`,
      ];
    }
    if (image.copies.length === 0) return [`Image ${index + 1} has no copies for readers yet.`];
    return [];
  });
  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href={backHref} className="underline underline-offset-4">
          {backLabel}
        </Link>
      </p>
      <section
        aria-labelledby="preview-heading"
        className="space-y-3 rounded border-2 border-sepia-text p-4"
      >
        <h1 id="preview-heading" className="font-semibold">
          Preview of the draft (not public)
        </h1>
        <p className="text-sm" data-testid="preview-version" data-version={version}>
          Draft version {version}, saved {dateTime.format(new Date(savedAt))} (UTC). Publishing
          makes exactly this text public; later edits stay in the draft until you publish again.
        </p>
        {warning ? <p className="text-sm font-medium">{warning}</p> : null}
        {figureProblems.length > 0 ? (
          <ul
            className="list-disc space-y-1 pl-5 text-sm font-medium"
            data-testid="figure-problems"
          >
            {figureProblems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}
        <ActionButton
          action={action}
          fields={{ ...fields, version }}
          label="Publish this version"
          variant="primary"
        />
      </section>
      <article className="layout-reading rounded border border-parchment" data-testid="preview">
        <ReadingHeader
          locale="en"
          kind={kind}
          lang={lang}
          title={title}
          above={above}
          back={false}
        />
        <div className="py-10 text-lg">
          <WorkText
            doc={doc}
            lang={lang}
            locale="en"
            idPrefix="preview-"
            sidenotes={kind === "essay"}
            figures={figures}
          />
        </div>
      </article>
    </div>
  );
}
