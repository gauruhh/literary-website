import { getTranslations } from "next-intl/server";
import { FORM_ICON, Icon } from "@/components/ui/Icon";
import { PublicationMeta } from "@/components/literary/PublicationMeta";
import { Link } from "@/i18n/navigation";
import type { LiteraryForm } from "@/lib/content/types";
import type { Catalogue } from "@/features/catalogue/catalogue";
import { formOf } from "@/features/catalogue/catalogue";
import { Reactions } from "@/features/engagement/Reactions";
import { Comments } from "@/features/comments/Comments";
import type { CollectionNeighbours } from "./queries";
import { GUEST_PROMPT_ID } from "./guest";
import { otherWorks, uniqueNeighbours } from "./read-next";
import { textLang } from "./WorkText";

/**
 * The ending of a work (owner's order, 2026-12-17, replacing Batch A's): reactions, comments,
 * Read next (the next and previous work of each collection and its "All works in …"), more of
 * the same form, then all of this form and search. It follows a standalone work's text, a
 * chaptered work's page, or (D5) the final chapter of a work the author marked complete.
 * Server-rendered: the guest prompt is a native popover, so visitors download no script.
 */
export async function WorkEnding({
  work,
  locale,
  perRequest,
  collections,
  catalogue,
  exclude,
  returnPath,
}: {
  work: { id: string; slug: string; kind: string };
  locale: "ne" | "en";
  perRequest: boolean;
  collections: readonly CollectionNeighbours[];
  /** The cached catalogue, or null when it cannot be read (Read next then shows less). */
  catalogue: Catalogue | null;
  /** Works never offered here (the work's own translations). */
  exclude: ReadonlySet<string>;
  /** Where a guest returns after signing in (this page, without the locale). */
  returnPath: string;
}) {
  const form = formOf(work.kind);
  return (
    <div className="work-ending">
      <Reactions workId={work.id} locale={locale} perRequest={perRequest} />
      <Comments workId={work.id} locale={locale} perRequest={perRequest} />
      <ReadNext
        work={work}
        form={form}
        locale={locale}
        collections={collections}
        catalogue={catalogue}
        exclude={exclude}
      />
      <ExploreLinks form={form} locale={locale} />
      <GuestPrompt locale={locale} returnPath={returnPath} />
    </div>
  );
}

async function ReadNext({
  work,
  form,
  locale,
  collections,
  catalogue,
  exclude,
}: {
  work: { id: string };
  form: LiteraryForm;
  locale: "ne" | "en";
  collections: readonly CollectionNeighbours[];
  catalogue: Catalogue | null;
  exclude: ReadonlySet<string>;
}) {
  const t = await getTranslations({ locale, namespace: "Reading" });
  const forms = await getTranslations({ locale, namespace: "Work" });
  // Each work is offered once (owner, 2026-12-17): a neighbour that an earlier series or
  // collection already offers is left out of the later ones, which keep their own link to the
  // whole collection; the other works never repeat a neighbour.
  const neighbours = uniqueNeighbours(collections);
  const offered = new Set(exclude);
  for (const neighbour of neighbours.flatMap((entry) => [entry.next, entry.previous])) {
    const listed = neighbour && catalogue?.works.find((w) => w.slug === neighbour.slug);
    if (listed) offered.add(listed.id);
  }
  const others = catalogue ? otherWorks(catalogue.works, { id: work.id, form }, offered) : [];
  if (collections.length === 0 && others.length === 0) return null;

  return (
    <section className="read-next" aria-labelledby="read-next-heading" data-testid="read-next">
      <h2 id="read-next-heading" className="smallcaps read-next-heading">
        {t("readNext")}
      </h2>
      {neighbours.map((collection) => (
        <nav
          key={collection.slug}
          aria-label={t("collectionNav", { title: collection.title })}
          className="read-next-series"
          data-testid="collection-nav"
        >
          {collection.next ? (
            <Link href={`/works/${collection.next.slug}`} className="read-next-primary">
              {/* The collection's name keeps the author's letter case (owner, 2026-12-17). */}
              <span className="read-next-label">{t("nextIn", { title: collection.title })}</span>
              <span className="read-next-title" lang={textLang(collection.next.lang)}>
                {collection.next.title}
              </span>
              <Icon name="right" className="site-icon read-next-arrow" />
            </Link>
          ) : null}
          <p className="read-next-links">
            {collection.previous ? (
              <Link href={`/works/${collection.previous.slug}`} className="text-link">
                <Icon name="left" className="site-icon" />
                <span>
                  {t("previousIn", { title: collection.title })}{" "}
                  <span lang={textLang(collection.previous.lang)}>{collection.previous.title}</span>
                </span>
              </Link>
            ) : null}
            <Link href={`/collections/${collection.slug}`} className="text-link">
              <Icon name="list" className="site-icon" />
              {t("backToCollection", { title: collection.title })}
            </Link>
          </p>
        </nav>
      ))}
      {others.length > 0 ? (
        <div className="read-next-more">
          <h3 className="read-next-subheading">{t(`moreForm.${form}`)}</h3>
          <ul className="read-next-grid" data-testid="read-next-others">
            {others.map((other) => (
              <li key={other.id} className="card read-next-card" data-testid="read-next-work">
                <p className="smallcaps read-next-form">{forms(`form.${other.form}`)}</p>
                <p className="read-next-title" lang={other.lang}>
                  <Link href={other.href!} className="card-link">
                    {other.title}
                  </Link>
                </p>
                <PublicationMeta work={other} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

async function ExploreLinks({ form, locale }: { form: LiteraryForm; locale: "ne" | "en" }) {
  const t = await getTranslations({ locale, namespace: "Reading" });
  return (
    <p className="explore-links" data-testid="explore-links">
      <Link href={`/${form}`} className="text-link">
        <Icon name={FORM_ICON[form]} className="site-icon" />
        {t(`allForm.${form}`)}
      </Link>
      <Link href="/search" className="text-link">
        <Icon name="search" className="site-icon" />
        {t("searchAll")}
      </Link>
    </p>
  );
}

/**
 * Shown only when a visitor tries to react or comment (owner, 2026-12-17): a native popover
 * (no script; Escape and a click outside close it), opened by those controls. Reading never
 * needs an account.
 */
async function GuestPrompt({ locale, returnPath }: { locale: "ne" | "en"; returnPath: string }) {
  const t = await getTranslations({ locale, namespace: "Guest" });
  const next = encodeURIComponent(`/${locale}${returnPath}`);
  return (
    <div
      id={GUEST_PROMPT_ID}
      popover="auto"
      role="dialog"
      aria-labelledby={`${GUEST_PROMPT_ID}-title`}
      className="guest-prompt"
      data-testid="guest-prompt"
    >
      <p id={`${GUEST_PROMPT_ID}-title`} className="guest-prompt-title">
        {t("title")}
      </p>
      <p className="guest-prompt-text">{t("text")}</p>
      <p className="guest-prompt-actions">
        <a href={`/${locale}/account/sign-up?next=${next}`} className="button">
          {t("createAccount")}
        </a>
        <a href={`/${locale}/account/sign-in?next=${next}`} className="button button-quiet">
          {t("signIn")}
        </a>
        <button
          type="button"
          popoverTarget={GUEST_PROMPT_ID}
          popoverTargetAction="hide"
          className="text-link guest-prompt-cancel"
        >
          {t("cancel")}
        </button>
      </p>
    </div>
  );
}
