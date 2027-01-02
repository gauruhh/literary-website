import { beforeEach, describe, expect, it, vi } from "vitest";
import { shareMetadata, shareWork } from "./queries";

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
const reads = vi.hoisted(() => ({
  getPublishedWork: vi.fn(),
  getWorkListing: vi.fn(),
  loadWorkMedia: vi.fn(),
}));
vi.mock("@/features/reading/queries", () => reads);

describe("what a sharing card may show", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    reads.getPublishedWork.mockResolvedValue(null);
    reads.getWorkListing.mockResolvedValue(null);
  });

  it("a public work: its title and the first cover copy that is large enough", async () => {
    reads.getPublishedWork.mockResolvedValue({ id: "w1", title: "Placeholder" });
    reads.loadWorkMedia.mockResolvedValue({
      cover: [
        { id: "small", w: 320, h: 480 },
        { id: "middle", w: 640, h: 960 },
        { id: "large", w: 1280, h: 1920 },
      ],
      pdf: null,
    });
    expect(await shareWork("placeholder")).toEqual({ title: "Placeholder", coverId: "middle" });
  });

  it("a protected work: the approved title only; its artwork is never looked up", async () => {
    reads.getWorkListing.mockResolvedValue({ title: "Protected placeholder", id: "w2" });
    expect(await shareWork("protected-placeholder")).toEqual({
      title: "Protected placeholder",
      coverId: null,
    });
    expect(reads.loadWorkMedia).not.toHaveBeenCalled();
  });

  it("anything else: nothing, and the page falls back to the site's card", async () => {
    expect(await shareWork("a-draft")).toBeNull();
    expect(await shareWork("../../etc")).toBeNull();
    const og = await shareMetadata({
      locale: "ne",
      type: "article",
      title: "Placeholder",
      path: "/works/a-draft",
      work: "a-draft",
    });
    expect(og).toMatchObject({
      siteName: "Gauruh",
      url: "/ne/works/a-draft",
      images: [{ url: "/share/ne.jpg", width: 1200, height: 630 }],
    });
  });
});
