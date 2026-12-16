import { NextIntlClientProvider } from "next-intl";
import { type ComponentProps, createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import ne from "../../../messages/ne.json";
import type { CollectionSummary, PublicationSummary } from "@/lib/content/types";
import { CollectionCard } from "./CollectionCard";
import { CoverCard } from "./CoverCard";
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
    expect(html).toContain('class="work-tile-type" lang="en"');
    expect(html).toContain(">Poetry</p>");
    expect(html).toMatch(/<h3 lang="en" class="card-title"><a href="\/works\/placeholder-poem"/);
    expect(html).toContain("Dec 16, 2026");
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
