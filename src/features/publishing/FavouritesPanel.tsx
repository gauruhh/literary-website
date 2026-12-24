import { addFavourite, moveFavourite, removeFavourite } from "./actions";
import { AddFavouriteForm } from "./forms";
import { getHomeFavourites, type FavouriteWork } from "./queries";
import { ReorderList } from "./ReorderList";
import { KIND_LABELS, LANG_LABELS } from "@/features/works/schema";

/*
 * The author's home favourites (D3, migration 17): at most three published works, chosen and
 * ordered here, shown on the home page in this order. Each change saves the whole selection
 * in one audited database call (public.set_featured_works, aal2); a work that is unpublished
 * or moved to Trash leaves the selection by itself.
 */

const label = (work: FavouriteWork) =>
  `${work.title} (${KIND_LABELS[work.kind]}, ${LANG_LABELS[work.lang]})`;

export async function FavouritesPanel() {
  let data: Awaited<ReturnType<typeof getHomeFavourites>>;
  try {
    data = await getHomeFavourites();
  } catch {
    return (
      <p role="alert" className="text-danger">
        The favourites could not be loaded.
      </p>
    );
  }
  const { favourites, candidates } = data;
  return (
    <div className="space-y-4" data-testid="favourites-panel">
      <p className="text-sm text-ink-muted">
        Up to three published works, shown on the home page in this order. With none chosen, the
        home page has no favourites section.
      </p>
      <ReorderList
        items={favourites.map((work) => ({
          id: work.id,
          title: work.title,
          lang: work.lang === "mixed" ? undefined : work.lang,
          href: `/admin/works/${work.id}`,
          details: KIND_LABELS[work.kind],
        }))}
        move={moveFavourite}
        fields={{}}
        itemField="workId"
        rowAction={{
          action: removeFavourite,
          label: "Remove",
          ariaLabel: "Remove “{title}” from the favourites",
        }}
        label="Home favourites, in order"
        emptyText="No favourites chosen."
        listTestId="favourites"
        rowTestId="favourite"
        messageTestId="favourites-message"
      />
      <AddFavouriteForm
        action={addFavourite}
        full={favourites.length >= 3}
        candidates={candidates.map((work) => ({ id: work.id, label: label(work) }))}
      />
    </div>
  );
}
