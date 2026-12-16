import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicationSummary } from "@/lib/content/types";

vi.mock("server-only", () => ({}));
const getWorkMedia = vi.fn();
vi.mock("@/features/reading/queries", () => ({ getWorkMedia: (id: string) => getWorkMedia(id) }));

const { cardArt, cardArtFrom, cardArts } = await import("./covers");

const alt = { ne: "", en: "" };
const work = (id: string, extra: Partial<PublicationSummary> = {}): PublicationSummary => ({
  id,
  slug: id,
  form: "stories",
  lang: "en",
  title: `Placeholder ${id}`,
  opening: [],
  publishedOn: "2026-12-01",
  href: `/works/${id}`,
  isPlaceholder: false,
  ...extra,
});

beforeEach(() => {
  getWorkMedia.mockReset();
  getWorkMedia.mockResolvedValue({
    cover: [
      { id: "v320", w: 320, h: 480, alt },
      { id: "v640", w: 640, h: 960, alt },
      { id: "v1280", w: 1280, h: 1920, alt },
    ],
    pdf: null,
  });
});

describe("card covers (P7-4)", () => {
  it("uses only the served copies, through the media route", async () => {
    const art = await cardArt(work("a"));
    expect(art).toEqual({
      src: "/media/v640",
      width: 640,
      height: 960,
      srcSet: "/media/v320 320w, /media/v640 640w, /media/v1280 1280w",
    });
  });

  it("never looks up a protected work's cover (C7)", async () => {
    expect(await cardArt(work("p", { isProtected: true }))).toBeUndefined();
    const arts = await cardArts([work("p", { isProtected: true }), work("a")]);
    expect([...arts.keys()]).toEqual(["a"]);
    expect(getWorkMedia).toHaveBeenCalledTimes(1);
    expect(getWorkMedia).toHaveBeenCalledWith("a");
  });

  it("falls back to the typographic cover without a cover or on a failure", async () => {
    expect(cardArtFrom([])).toBeUndefined();
    getWorkMedia.mockRejectedValueOnce(new Error("unavailable"));
    expect(await cardArt(work("a"))).toBeUndefined();
  });
});
