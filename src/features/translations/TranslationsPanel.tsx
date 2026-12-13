import type { TranslationAdmin, TranslationWork } from "./queries";
import { LinkTranslationForm, UnlinkTranslationButton } from "./TranslationForms";

const LANG_NAMES: Record<string, string> = {
  ne: "Nepali",
  en: "English",
  mixed: "Nepali and English",
};

function describe(work: TranslationWork): string {
  const notes = [
    LANG_NAMES[work.lang] ?? work.lang,
    work.inTrash ? "in Trash" : work.status,
    ...(work.protected ? ["protected"] : []),
  ];
  return `${work.title} (${notes.join(", ")})`;
}

/**
 * FR-19: the work's translation links on its admin page (English, like the rest of the
 * admin). Readers see only listed partners; drafts and works in Trash are never shown to them.
 */
export function TranslationsPanel({ workId, admin }: { workId: string; admin: TranslationAdmin }) {
  const titleLang = (work: TranslationWork) => (work.lang === "mixed" ? undefined : work.lang);
  return (
    <section
      aria-labelledby="translations-heading"
      className="space-y-3 rounded border border-parchment p-4"
      data-testid="translations-panel"
    >
      <h2 id="translations-heading" className="font-semibold">
        Translations
      </h2>
      {admin.role === "none" ? (
        <p className="text-sm">This work is not linked to a translation.</p>
      ) : null}
      {admin.role === "translation" && admin.original ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p>
            This work is a translation of{" "}
            <a href={`/admin/works/${admin.original.id}`} className="underline underline-offset-4">
              <span lang={titleLang(admin.original)}>{admin.original.title}</span>
            </a>{" "}
            ({LANG_NAMES[admin.original.lang] ?? admin.original.lang}).
          </p>
          <UnlinkTranslationButton workId={workId} label="Remove the link to the original" />
        </div>
      ) : null}
      {admin.role === "original" ? (
        <p className="text-sm">This is the original. Its translations:</p>
      ) : null}
      {admin.translations.filter((work) => work.id !== workId).length > 0 ? (
        <ul className="space-y-2 text-sm">
          {admin.translations
            .filter((work) => work.id !== workId)
            .map((work) => (
              <li key={work.id} className="flex flex-wrap items-center gap-2">
                <a href={`/admin/works/${work.id}`} className="underline underline-offset-4">
                  <span lang={titleLang(work)}>{work.title}</span>
                </a>
                <span className="text-ink-muted">
                  {describe(work).slice(work.title.length + 1)}
                </span>
                {admin.role === "original" ? (
                  <UnlinkTranslationButton
                    workId={work.id}
                    label={`Remove the link to ${work.title}`}
                  />
                ) : null}
              </li>
            ))}
        </ul>
      ) : null}
      {admin.role === "translation" ? (
        <p className="text-sm text-ink-muted">
          To link more translations, open the original. To change the original, remove this link
          first.
        </p>
      ) : (
        <LinkTranslationForm
          workId={workId}
          fixedRole={admin.role === "original" ? "original" : undefined}
          candidates={admin.candidates
            .filter((work) => admin.role === "none" || work.group === "none")
            .map((work) => ({ id: work.id, label: describe(work) }))}
        />
      )}
    </section>
  );
}
