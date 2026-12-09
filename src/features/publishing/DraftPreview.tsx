import Link from "next/link";
import type { LiteraryDoc } from "@/lib/content/doc/model";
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
}) {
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
        <ActionButton
          action={action}
          fields={{ ...fields, version }}
          label="Publish this version"
          variant="primary"
        />
      </section>
      <article className="layout-reading rounded border border-parchment" data-testid="preview">
        <ReadingHeader locale="en" kind={kind} lang={lang} title={title} above={above} />
        <div className="py-10 text-lg">
          <WorkText
            doc={doc}
            lang={lang}
            locale="en"
            idPrefix="preview-"
            sidenotes={kind === "essay"}
          />
        </div>
      </article>
    </div>
  );
}
