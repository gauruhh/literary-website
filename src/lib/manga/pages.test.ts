import { describe, expect, it } from "vitest";
import { docMedia, isImagePage, isPdfPage, isTreePage } from "./model";
import { mangaDocSchema } from "./schema";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const S = "44444444-4444-4444-8444-444444444444";

const image = {
  id: "img1",
  img: [
    { id: A, w: 480 },
    { id: B, w: 960 },
  ],
  w: 960,
  h: 1400,
  alt: { ne: "", en: "Placeholder page" },
};
const pdf = { id: "pdf1", pdf: C, n: 2, w: null, h: null };
const tree = { id: "p1", tree: S, w: 800, h: 1200 };

describe("manga pages: vector, image and PDF", () => {
  it("accepts each kind of page and tells them apart", () => {
    const doc = mangaDocSchema.parse({
      type: "manga",
      pages: [tree, image, pdf],
      media: docMedia([tree, image, pdf]),
    });
    expect(doc.pages.map((page) => [isTreePage(page), isImagePage(page), isPdfPage(page)])).toEqual(
      [
        [true, false, false],
        [false, true, false],
        [false, false, true],
      ],
    );
  });

  it("lists every derived file once, the stylesheet included (built on the server, R1)", () => {
    expect(docMedia([tree, image, pdf, { ...pdf, id: "pdf2", n: 3 }], S)).toEqual([S, A, B, C]);
  });

  it("refuses mixed or incomplete page entries", () => {
    const bad = [
      { ...image, tree: S }, // two kinds at once
      { ...image, img: [] }, // no variant
      { ...image, alt: { en: "x" } }, // both alt languages are required
      { ...image, img: [{ id: "not-a-uuid", w: 480 }] },
      { ...pdf, n: 0 },
      { ...pdf, n: 1.5 },
      { ...pdf, url: "https://example.org/a.pdf" }, // no extra keys
      { id: "x", src: "https://example.org/a.png", w: 1, h: 1 },
    ];
    for (const page of bad) {
      expect(mangaDocSchema.safeParse({ type: "manga", pages: [page], media: [] }).success).toBe(
        false,
      );
    }
  });
});
