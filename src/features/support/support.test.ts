import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { photoLike } from "../../../tests/support/media-fixtures";
import { filterHref, parseFilter } from "./filter";
import { isLastStep, isQuietStep, quietLines, quietName } from "./quiet";
import { pictureRoom, readRequest } from "./shape";

vi.mock("server-only", () => ({}));
const { announce, openPicture, readPictures, storePictures } = await import("./files");

const file = (bytes: Uint8Array<ArrayBuffer>, name = "a.png", type = "image/png") =>
  new File([bytes], name, { type });
const form = (...files: File[]) => {
  const data = new FormData();
  for (const one of files) data.append("pictures", one);
  return data;
};
const photo = async (kind: "jpeg" | "png" | "webp" | "avif", side = 40) =>
  new Uint8Array(await photoLike(side, side, kind));

describe("pictures of a request", () => {
  it("are drawn anew as WebP, without camera or place", async () => {
    const source = await sharp({
      create: { width: 60, height: 30, channels: 3, background: "#884422" },
    })
      .withExif({ IFD0: { Make: "Placeholder camera" }, IFD3: { GPSLatitudeRef: "N" } })
      .jpeg()
      .toBuffer();
    expect((await sharp(source).metadata()).exif).toBeDefined();
    const read = await readPictures(form(file(new Uint8Array(source))));
    if (!Array.isArray(read)) throw new Error("not read");
    const [picture] = read;
    const made = await sharp(picture!.bytes).metadata();
    expect(made).toMatchObject({ format: "webp", width: 60, height: 30 });
    expect([made.exif, made.xmp, made.iptc]).toEqual([undefined, undefined, undefined]);
    expect(announce(read)).toEqual([{ bytes: picture!.bytes.byteLength, width: 60, height: 30 }]);
  });

  it("are known by their content: names and declared types count for nothing", async () => {
    const page = new TextEncoder().encode("<!DOCTYPE html><script>1</script>");
    expect(await readPictures(form(file(page)))).toBeNull();
    expect(await readPictures(form(file(await photo("avif"))))).toBeNull();
    expect(await readPictures(form(file(await photo("jpeg"), "x.exe", "text/html")))).toHaveLength(
      1,
    );
    // One unusable picture refuses them all: nobody is left guessing which one arrived.
    expect(await readPictures(form(file(await photo("png")), file(page)))).toBeNull();
  });

  it("are three at most, of five megabytes each", async () => {
    const one = file(await photo("png"));
    expect(await readPictures(form(one, one, one))).toHaveLength(3);
    expect(await readPictures(form(one, one, one, one))).toBeNull();
    expect(await readPictures(form(file(new Uint8Array(5 * 1024 * 1024 + 1))))).toBeNull();
    // What a browser sends for an empty field.
    expect(await readPictures(form(file(new Uint8Array(0), "")))).toEqual([]);
  });
});

describe("their storage", () => {
  const upload = vi.fn(async () => ({ error: null as object | null }));
  const download = vi.fn(async () => ({ data: new Blob(["x"]) }));
  const rpc = vi.fn(async () => ({ data: null as string | null, error: null as object | null }));
  const client = { rpc, storage: { from: () => ({ upload, download }) } } as never;
  const pictures = [{ bytes: Buffer.from("x"), width: 1, height: 1 }];
  const places = [{ id: "1", path: "requests/1.webp" }];
  beforeEach(() => vi.clearAllMocks());

  it("is told to the database picture by picture; a lost one is reported", async () => {
    expect(await storePictures(client, places, pictures)).toBe(true);
    expect(rpc).toHaveBeenCalledWith("support_file_stored", { p_id: "1" });
    upload.mockResolvedValueOnce({ error: {} });
    expect(await storePictures(client, places, pictures)).toBe(false);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(await storePictures(client, [], pictures)).toBe(false);
  });

  it("opens only what the database allows", async () => {
    expect(await openPicture(client, "1")).toBeNull();
    expect(download).not.toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ data: "requests/1.webp", error: null });
    expect(await openPicture(client, "1", "key")).toBeInstanceOf(Blob);
  });
});

describe("a request as the database gives it", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const picture = { id: ID, width: 1, height: 1 };
  const request = {
    id: ID,
    ref: "GAU-2026-00125",
    category: "account",
    status: "waiting",
    created: "2027-01-05T00:00:00Z",
    last: "2027-01-05T00:00:00Z",
    hidden: false,
    reopen_until: null,
    messages: [{ id: ID, author: false, body: "Placeholder", at: "x", files: [picture, picture] }],
  };
  it("is read whole or not at all", () => {
    expect(pictureRoom(readRequest(request)!)).toBe(1);
    expect(readRequest({ ...request, status: "other" })).toBeNull();
    expect(readRequest(null)).toBeNull();
  });
});

describe("the Studio's list", () => {
  it("keeps its filters in the address and ignores what it does not know", () => {
    const query = { view: "all", category: "privacy", priority: "high", find: " 125 ", page: "3" };
    const filter = parseFilter(query);
    expect(filter).toMatchObject({ view: "all", find: "125", page: 2 });
    expect(filterHref(filter, { page: 2 })).toBe(
      "/admin/support?view=all&category=privacy&priority=high&find=125&page=3",
    );
    // Something else is a new list: from its first page.
    expect(filterHref(filter, { priority: null, find: "" })).toBe(
      "/admin/support?view=all&category=privacy",
    );
    const nothing = parseFilter({ view: "toString", category: "x", priority: ["a"], page: "-1" });
    expect(filterHref(nothing)).toBe("/admin/support");
    expect(nothing.page).toBe(0);
  });

  it("filters by how long it has waited, in the steps that exist only", () => {
    const filter = parseFilter({ view: "quiet", quiet: "90" });
    expect(filterHref(filter)).toBe("/admin/support?view=quiet&quiet=90");
    expect(parseFilter({ quiet: "45" }).quiet).toBeNull();
    expect(parseFilter({ quiet: ["90"] }).quiet).toBeNull();
    expect([0, 7, 14, 21, 28, 30, 60, 90].filter(isQuietStep)).toEqual([7, 14, 21, 30, 60, 90]);
    expect(parseFilter({ quiet: "14" }).quiet).toBe(14);
    expect(quietName(14)).toBe("Privacy: 14 days");
    expect(quietName(60)).toBe("60 days without news");
  });

  it("points out the most urgent first and says nothing about empty steps", () => {
    expect(quietLines({ quiet30: 2, quiet60: 0, quiet90: 1 })).toEqual([
      { step: 90, count: 1 },
      { step: 30, count: 2 },
    ]);
    expect(
      quietLines({ quiet7: 1, quiet14: 1, quiet21: 1, quiet30: 1, quiet60: 1, quiet90: 1 }).map(
        ({ step }) => step,
      ),
    ).toEqual([21, 90, 14, 60, 7, 30]);
    expect(([7, 14, 21, 30, 60, 90] as const).filter(isLastStep)).toEqual([21, 90]);
    expect(quietLines({ quiet30: 0, quiet60: 0, quiet90: 0 })).toEqual([]);
  });
});
