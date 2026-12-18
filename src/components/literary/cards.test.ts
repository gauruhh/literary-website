import { NextIntlClientProvider } from "next-intl";
import { type ComponentProps, createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import ne from "../../../messages/ne.json";
import type { CollectionSummary, PublicationSummary } from "@/lib/content/types";
import { BookCard } from "./BookCard";
import { CollectionBar } from "./CollectionBar";
import { CollectionCard } from "./CollectionCard";
import { CoverCard } from "./CoverCard";
import { EntryCard } from "./EntryCard";
import { FeatureWork } from "./FeatureWork";
import { IndexRow } from "./IndexRow";
import { WorkTile } from "./WorkTile";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    h("a", { href, ...rest }, children),
}));

/* Fabricated placeholder records only. */
const poem: PublicationSummary = {
  id: "w1",
  slug: "placeholder-poem",
  form: "poetry",
  lang: "en",
  title: "Placeholder poem with a long title that has to wrap on a narrow phone screen",
  opening: ["Placeholder line."],
  publishedOn: "2026-12-16",
  wordCount: 120,
  href: "/works/placeholder-poem",
  isPlaceholder: true,
};
const imageOnly: PublicationSummary = {
  ...poem,
  id: "w2",
  form: "writings",
  title: "Placeholder illustrated work",
  wordCount: 0,
  figureCount: 3,
};
const locked: PublicationSummary = {
  id: "w3",
  slug: "placeholder-locked",
  form: "manga",
  lang: "ne",
  title: "नमुना सुरक्षित चित्रकथा",
  opening: [],
  publishedOn: "2026-12-01",
  href: "/works/placeholder-locked",
  isPlaceholder: true,
  isProtected: true,
};
const series: CollectionSummary = {
  id: "c1",
  slug: "placeholder-series",
  kind: "series",
  form: "stories",
  lang: "ne",
  title: "नमुना शृङ्खला",
  workCount: 2,
  tone: "parchment",
  href: "/collections/placeholder-series",
  isPlaceholder: true,
};
const art = { src: "/media/placeholder", width: 600, height: 900 };

function render(node: ReactNode, locale: "en" | "ne" = "en") {
  return renderToStaticMarkup(
    h(NextIntlClientProvider, {
      locale,
      // The JSON imports are plain strings; the provider's type is the literal message catalogue.
      messages: (locale === "en" ? en : ne) as unknown as ComponentProps<
        typeof NextIntlClientProvider
      >["messages"],
      timeZone: "UTC",
      children: node,
    }),
  );
}

describe("shared cards (P7-3)", () => {
  it("work tile: typographic panel without artwork, form, linked title, short date", () => {
    const html = render(h(WorkTile, { work: poem }));
    expect(html).toContain('data-testid="work-tile"');
    expect(html).toContain('class="work-tile-type"');
    // Without artwork the title is shown once, as the link (owner, 2026-12-17).
    expect(html.split(poem.title).length - 1).toBe(1);
    expect(html).toContain(">Poetry</p>");
    expect(html).toMatch(/<h3 lang="en" class="card-title"><a href="\/works\/placeholder-poem"/);
    expect(html).toContain("16 Dec 2026");
    expect(html).toContain("min read");
  });

  it("artwork is shown whole and decorative; an image-only work counts its images", () => {
    const html = render(h(WorkTile, { work: imageOnly, art }));
    expect(html).toContain('<img src="/media/placeholder" alt="" width="600" height="900"');
    expect(html).toContain("3 images");
    expect(html).not.toContain("min read");
  });

  it("a protected work shows only public fields: lock, no artwork, no reading time", () => {
    const html = render(h(CoverCard, { work: locked, art }), "ne");
    expect(html).not.toContain("<img");
    expect(html).toContain('data-testid="protected-badge"');
    expect(html).toContain("सुरक्षित");
    expect(html).not.toContain("मिनेट");
    expect(html).toContain('lang="ne"');
  });

  it("collection card: cover in the collection's tone, form and kind, count, arrow", () => {
    const html = render(h(CollectionCard, { collection: series }), "ne");
    expect(html).toContain('data-testid="collection-card"');
    expect(html).toContain("type-cover type-cover-3");
    expect(html).toContain("कथा · शृङ्खला");
    expect(html).toContain("२ रचना");
    expect(html).toContain('href="/collections/placeholder-series"');
  });
});

describe("page cards (P7-4)", () => {
  /* The author's verse, as authored: the indentation of line two must survive. */
  const verse: PublicationSummary = {
    ...poem,
    id: "w4",
    title: "Placeholder verse",
    opening: ["Placeholder line one,", "    indented line two,", "line three.", "four", "five"],
  };

  it("Nepali card dates read day, month, year (never year first)", () => {
    const html = render(h(WorkTile, { work: locked }), "ne");
    expect(html).toContain("१ डिसेम्बर २०२६");
    expect(html).not.toContain("२०२६ डिसेम्बर");
  });

  it("feature: verse opening keeps its lines and indentation, four lines at most", () => {
    const html = render(h(FeatureWork, { work: verse, artSide: "none" }));
    expect(html).toContain('data-testid="feature-work"');
    expect(html).toContain("Latest poem");
    expect(html).toContain('<span class="verse-line">    indented line two,</span>');
    expect(html).not.toContain("five");
    expect(html).toMatch(
      /<a href="\/works\/placeholder-poem" class="button">Read<span class="sr-only">: Placeholder verse<\/span>/,
    );
  });

  it("feature: a protected work shows a typographic cover and the lock, never artwork", () => {
    const html = render(h(FeatureWork, { work: locked, art, artSide: "start" }), "ne");
    expect(html).not.toContain("<img");
    expect(html).toContain("type-cover");
    expect(html).toContain('data-testid="protected-badge"');
    expect(html).toContain("पछिल्लो चित्रकथा");
  });

  it("without a cover, no card shows the same title twice; with one, the image stays decorative", () => {
    const manga = { ...poem, form: "manga" as const };
    for (const html of [
      render(h(CoverCard, { work: manga })),
      render(h(BookCard, { work: { ...poem, form: "stories" } })),
      render(h(FeatureWork, { work: manga, artSide: "start" })),
      render(h(WorkTile, { work: poem })),
    ]) {
      // Visible text only: a "Read" button may name the work for screen readers.
      const visible = html.replace(/<span class="sr-only">[^<]*<\/span>/g, "");
      expect(visible.split(poem.title).length - 1).toBe(1);
      expect(html).not.toContain("type-cover-title");
    }
    const covered = render(h(CoverCard, { work: manga, art }));
    expect(covered).toContain('alt=""');
    expect(covered.split(poem.title).length - 1).toBe(1);
  });

  it("feature and book: served artwork with its sizes; book falls back to a small cover", () => {
    const withSet = { ...art, srcSet: "/media/a 320w, /media/b 640w" };
    const feature = render(h(FeatureWork, { work: imageOnly, art: withSet, artSide: "end" }));
    expect(feature).toContain('srcSet="/media/a 320w, /media/b 640w"');
    expect(feature).toContain("feature-end");
    const book = render(h(BookCard, { work: { ...poem, form: "stories" } }));
    expect(book).toMatch(/class="type-cover +type-cover-sm"/);
    expect(book).toContain(">Story</p>");
    expect(render(h(BookCard, { work: locked, art }), "ne")).not.toContain("<img");
  });

  it("entry: an image-only writing is labelled Illustrated; the opening is clamped, not cut", () => {
    const html = render(
      h(EntryCard, { work: { ...imageOnly, opening: ["Placeholder opening."] } }),
    );
    expect(html).toContain(">Illustrated</p>");
    expect(html).toContain('class="entry-desc clamp-2">Placeholder opening.</p>');
  });

  it("index row: padded number in the interface's digits, form only, lock for protected", () => {
    const html = render(h(IndexRow, { work: locked, n: 3, locale: "ne", formOnly: true }), "ne");
    expect(html).toContain(">०३</span>");
    expect(html).toContain("चित्रकथा");
    expect(html).toContain('data-testid="protected-badge"');
    expect(html).not.toContain("डिसेम्बर");
  });

  it("collection bar: tone, kind and form for screen readers, description only when asked", () => {
    const described = { ...series, description: "Placeholder description (fabricated)." };
    const bar = render(h(CollectionBar, { collection: described }), "ne");
    expect(bar).toContain("collection-bar collection-bar-3");
    expect(bar).toContain('<span class="sr-only"> (कथा, शृङ्खला)</span>');
    expect(bar).not.toContain("Placeholder description");
    const index = render(h(CollectionBar, { collection: described, description: true }), "ne");
    expect(index).toContain(
      'class="collection-bar-desc clamp-2">Placeholder description (fabricated).</p>',
    );
    expect(index).toContain("२ रचना");
  });
});
