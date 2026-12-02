import type { CollectionSummary, LiteraryForm, PublicationSummary } from "./types";

/**
 * PHASE 1 PLACEHOLDER FIXTURES. NOT LITERATURE.
 *
 * Every title and line here is a clearly labelled placeholder so the layout can be built and
 * tested before real works exist. English lines are "lorem ipsum"; Nepali lines read
 * "नमुना पङ्क्ति … यहाँ लेखकको पाठ आउनेछ" ("Sample line … the author's text will appear here").
 * Nothing here may be presented as, or replaced by, invented original writing (CLAUDE.md rule 1).
 * Phase 2 replaces this module with Supabase queries that return the same types.
 */

const NE_LINE = (n: string) => `नमुना पङ्क्ति ${n} — यहाँ लेखकको पाठ आउनेछ`;
const EN_LINE = [
  "Lorem ipsum dolor sit amet,",
  "    consectetur adipiscing elit,",
  "sed do eiusmod tempor incididunt",
  "    ut labore et dolore magna aliqua.",
] as const;

const NE_PROSE = [
  "नमुना अनुच्छेद। यो ठाउँमा लेखकको वास्तविक पाठ प्रकाशित हुनेछ; अहिले देखिएको सबै सामग्री केवल रूपरेखा जाँच्नका लागि हो।",
] as const;
const EN_PROSE = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation.",
] as const;

export const placeholderCollections: readonly CollectionSummary[] = [
  {
    id: "c1",
    slug: "placeholder-collection-ka",
    kind: "collection",
    form: "poetry",
    lang: "ne",
    title: "नमुना सङ्ग्रह क",
    workCount: 24,
    tone: "ink",
    isPlaceholder: true,
  },
  {
    id: "c2",
    slug: "placeholder-collection-a",
    kind: "collection",
    form: "poetry",
    lang: "en",
    title: "Placeholder Collection A",
    workCount: 12,
    tone: "sepia",
    isPlaceholder: true,
  },
  {
    id: "c3",
    slug: "placeholder-series-kha",
    kind: "series",
    form: "stories",
    lang: "ne",
    title: "नमुना शृङ्खला ख",
    workCount: 7,
    tone: "parchment",
    isPlaceholder: true,
  },
  {
    id: "c4",
    slug: "placeholder-collection-b",
    kind: "collection",
    form: "writings",
    lang: "en",
    title: "Placeholder Collection B",
    workCount: 9,
    tone: "night",
    isPlaceholder: true,
  },
  {
    id: "c5",
    slug: "placeholder-series-ga",
    kind: "series",
    form: "manga",
    lang: "ne",
    title: "नमुना चित्र-शृङ्खला ग",
    workCount: 5,
    tone: "sepia",
    isPlaceholder: true,
  },
  {
    id: "c6",
    slug: "placeholder-collection-gha",
    kind: "collection",
    form: "poetry",
    lang: "ne",
    title: "नमुना सङ्ग्रह घ",
    workCount: 31,
    tone: "parchment",
    isPlaceholder: true,
  },
  {
    id: "c7",
    slug: "placeholder-series-c",
    kind: "series",
    form: "stories",
    lang: "en",
    title: "Placeholder Series C",
    workCount: 4,
    tone: "ink",
    isPlaceholder: true,
  },
];

export const placeholderWorks: readonly PublicationSummary[] = [
  {
    id: "w1",
    slug: "placeholder-poem-1",
    form: "poetry",
    lang: "ne",
    title: "नमुना कविता १",
    opening: [NE_LINE("एक"), `    ${NE_LINE("दुई")}`, NE_LINE("तीन")],
    publishedOn: "2026-11-28",
    wordCount: 180,
    collectionId: "c1",
    isPlaceholder: true,
  },
  {
    id: "w2",
    slug: "placeholder-story-1",
    form: "stories",
    lang: "ne",
    title: "नमुना कथा १",
    opening: NE_PROSE,
    publishedOn: "2026-11-24",
    wordCount: 3400,
    chapterCount: 5,
    collectionId: "c3",
    isPlaceholder: true,
  },
  {
    id: "w3",
    slug: "placeholder-essay-1",
    form: "writings",
    lang: "en",
    title: "Placeholder Essay I",
    opening: EN_PROSE,
    publishedOn: "2026-11-20",
    wordCount: 1900,
    collectionId: "c4",
    isPlaceholder: true,
  },
  {
    id: "w4",
    slug: "placeholder-poem-2",
    form: "poetry",
    lang: "en",
    title: "Placeholder Poem II",
    opening: EN_LINE,
    publishedOn: "2026-11-17",
    wordCount: 140,
    collectionId: "c2",
    isPlaceholder: true,
  },
  {
    id: "w5",
    slug: "placeholder-manga-1",
    form: "manga",
    lang: "ne",
    title: "नमुना चित्रकथा १",
    opening: NE_PROSE,
    publishedOn: "2026-11-12",
    pageCount: 36,
    chapterCount: 3,
    collectionId: "c5",
    isPlaceholder: true,
  },
  {
    id: "w6",
    slug: "placeholder-poem-3",
    form: "poetry",
    lang: "ne",
    title: "नमुना कविता ३",
    opening: [NE_LINE("चार"), NE_LINE("पाँच")],
    publishedOn: "2026-11-08",
    wordCount: 96,
    collectionId: "c1",
    isPlaceholder: true,
  },
  {
    id: "w7",
    slug: "placeholder-reflection-1",
    form: "writings",
    lang: "ne",
    title: "नमुना चिन्तन १",
    opening: NE_PROSE,
    publishedOn: "2026-11-03",
    wordCount: 1250,
    isPlaceholder: true,
  },
  {
    id: "w8",
    slug: "placeholder-story-2",
    form: "stories",
    lang: "en",
    title: "Placeholder Story II",
    opening: EN_PROSE,
    publishedOn: "2026-10-29",
    wordCount: 5200,
    chapterCount: 1,
    collectionId: "c7",
    isPlaceholder: true,
  },
  {
    id: "w9",
    slug: "placeholder-manga-2",
    form: "manga",
    lang: "en",
    title: "Placeholder Illustrated Story II",
    opening: EN_PROSE,
    publishedOn: "2026-10-21",
    pageCount: 18,
    chapterCount: 1,
    isPlaceholder: true,
  },
  {
    id: "w10",
    slug: "placeholder-poem-4",
    form: "poetry",
    lang: "en",
    title: "Placeholder Poem IV",
    opening: EN_LINE.slice(0, 2),
    publishedOn: "2026-10-15",
    wordCount: 210,
    collectionId: "c2",
    isPlaceholder: true,
  },
];

/** Admin-curated "Selected" works, in display order (featured_rank in the schema). */
const SELECTED_IDS = ["w1", "w3", "w2"] as const;

export function getSelectedWorks(): PublicationSummary[] {
  return SELECTED_IDS.map((id) => placeholderWorks.find((w) => w.id === id)).filter(
    (w): w is PublicationSummary => w !== undefined,
  );
}

export function getRecentWorks(limit = 8): PublicationSummary[] {
  return [...placeholderWorks]
    .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn))
    .slice(0, limit);
}

export function getWorksByForm(form: LiteraryForm): PublicationSummary[] {
  return placeholderWorks.filter((w) => w.form === form);
}

export function getCollections(form?: LiteraryForm): CollectionSummary[] {
  return placeholderCollections.filter((c) => !form || c.form === form);
}

export function countByForm(form: LiteraryForm): number {
  return placeholderWorks.filter((w) => w.form === form).length;
}
