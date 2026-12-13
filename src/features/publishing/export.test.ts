import { describe, expect, it } from "vitest";
import type { LiteraryDoc } from "@/lib/content/doc/model";
import { buildExportEntries, exportPlainText, type ExportInput } from "./export";

// Placeholder text only (never real literature in tests).
const verseText = "[प्लेसहोल्डर] पहिलो पङ्क्ति\n\tभित्र सारिएको पङ्क्ति  \n\n[placeholder] last line";

const doc: LiteraryDoc = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "[placeholder] Part" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "[placeholder] prose", marks: [{ type: "italic" }] },
        { type: "footnote", attrs: { note: "[placeholder] note one" } },
        { type: "hardBreak" },
        { type: "text", text: "second line" },
      ],
    },
    { type: "verse", content: [{ type: "text", text: verseText }] },
    { type: "sectionBreak" },
    {
      type: "epigraph",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "[placeholder] epigraph" },
            { type: "footnote", attrs: { note: "[placeholder] note two" } },
          ],
        },
      ],
    },
  ],
};

const input: ExportInput = {
  work: {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "placeholder-story",
    kind: "story",
    lang: "ne",
    status: "published",
    publishedAt: "2026-12-03T00:00:00.000Z",
    draftVersion: 5,
    publishedVersion: 4,
  },
  draft: { title: "[प्लेसहोल्डर] शीर्षक", doc },
  published: { title: "[प्लेसहोल्डर] पुरानो शीर्षक", doc: { type: "doc", content: [] } },
  chapters: [
    {
      slug: "chapter-one",
      position: 1,
      status: "draft",
      inTrash: false,
      publishedAt: null,
      draft: { title: "[placeholder] Chapter", doc },
      published: null,
    },
  ],
  exportedAt: new Date("2026-12-03T10:00:00Z"),
};

describe("exportPlainText", () => {
  it("keeps verse byte-for-byte and numbers notes in order", () => {
    const text = exportPlainText({ title: "[placeholder] T", doc });
    expect(text).toContain(`\n\n${verseText}\n\n* * *\n\n`);
    expect(text).toContain("[placeholder] prose[1]\nsecond line");
    expect(text).toContain("[placeholder] epigraph[2]");
    expect(text.endsWith("Notes\n[1] [placeholder] note one\n[2] [placeholder] note two\n")).toBe(
      true,
    );
    expect(text.startsWith("[placeholder] T\n\n[placeholder] Part\n\n")).toBe(true);
  });

  it("handles an empty document", () => {
    expect(exportPlainText({ title: "x", doc: { type: "doc" } })).toBe("x\n\n\n");
  });
});

describe("buildExportEntries", () => {
  const entries = buildExportEntries(input);
  const byName = new Map(entries.map((entry) => [entry.name, entry.data as string]));

  it("contains the documents, a manifest and a README", () => {
    expect([...byName.keys()]).toEqual([
      "README.txt",
      "manifest.json",
      "draft/work.json",
      "draft/work.txt",
      "published/work.json",
      "published/work.txt",
      "chapters/001-chapter-one/draft.json",
      "chapters/001-chapter-one/draft.txt",
    ]);
  });

  it("stores the original documents losslessly", () => {
    expect(JSON.parse(byName.get("draft/work.json")!)).toEqual(input.draft);
    expect(JSON.parse(byName.get("published/work.json")!)).toEqual(input.published);
    expect(JSON.parse(byName.get("chapters/001-chapter-one/draft.json")!).doc).toEqual(doc);
  });

  it("describes the work in the manifest", () => {
    const manifest = JSON.parse(byName.get("manifest.json")!);
    expect(manifest.work).toEqual(input.work);
    expect(manifest.chapters[0]).toMatchObject({ slug: "chapter-one", inTrash: false });
    expect(manifest.files).toContain("draft/work.json");
    expect(byName.get("README.txt")).toContain("Published version: 4");
  });
  it("lists translation links in the manifest only when there are any (FR-19)", () => {
    expect(JSON.parse(byName.get("manifest.json")!).translations).toBeUndefined();
    const linked = buildExportEntries({
      ...input,
      translations: [
        {
          id: "00000000-0000-4000-8000-0000000000f1",
          slug: "placeholder-en",
          lang: "en",
          role: "translation",
        },
      ],
    });
    const manifest = JSON.parse(
      linked.find((entry) => entry.name === "manifest.json")!.data as string,
    );
    expect(manifest.translations).toEqual([
      {
        id: "00000000-0000-4000-8000-0000000000f1",
        slug: "placeholder-en",
        lang: "en",
        role: "translation",
      },
    ]);
  });
});

describe("export of a manga work (M5)", () => {
  const media = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      role: "original",
      kind: "image",
      mime: "image/png",
      filename: "page-1.png",
      bytes: 10,
      sha256: "a".repeat(64),
      path: "media/originals/11111111-1111-4111-8111-111111111111.png",
    },
  ];
  const manga = { draft: { type: "manga", pages: [], media: [] }, published: null };
  const mangaInput: ExportInput = {
    ...input,
    chapters: input.chapters.map((chapter) => ({ ...chapter, manga })),
    media,
  };

  it("writes each chapter's page list and lists the media with their SHA-256", () => {
    const entries = buildExportEntries(mangaInput);
    const names = entries.map((entry) => entry.name);
    const folder = names.find((name) => name.endsWith("/draft-pages.json"));
    expect(folder).toBeDefined();
    expect(names.some((name) => name.endsWith("/published-pages.json"))).toBe(false);
    const manifest = JSON.parse(entries.find((e) => e.name === "manifest.json")!.data as string);
    expect(manifest.mediaIncluded).toBe(false);
    expect(manifest.media).toEqual(media);
    expect(entries.find((e) => e.name === "README.txt")!.data).toContain("NOT in this archive");
  });

  it("names the media files in the README when the browser adds them", () => {
    const readme = buildExportEntries({ ...mangaInput, mediaIncluded: true }).find(
      (e) => e.name === "README.txt",
    )!.data as string;
    expect(readme).toContain(media[0]!.path);
    expect(readme).not.toContain("NOT in this archive");
  });

  it("adds nothing about media to a text work", () => {
    const manifest = JSON.parse(
      buildExportEntries(input).find((e) => e.name === "manifest.json")!.data as string,
    );
    expect(manifest.media).toBeUndefined();
  });
});

describe("export of figures (FR-07)", () => {
  it("names each image by its alt text, or as decorative, followed by its caption", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "figure",
          attrs: {
            mediaId: "0f000000-0000-4000-8000-000000000001",
            alt: "Placeholder alt",
            decorative: false,
          },
          content: [{ type: "text", text: "Placeholder caption" }],
        },
        {
          type: "figure",
          attrs: { mediaId: "0f000000-0000-4000-8000-000000000002", alt: "", decorative: true },
        },
      ],
    } as LiteraryDoc;
    expect(exportPlainText({ title: "Placeholder", doc })).toBe(
      "Placeholder\n\n[Image: Placeholder alt]\nPlaceholder caption\n\n[Image: decorative]\n",
    );
  });
});
