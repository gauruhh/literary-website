import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as MediaServer from "./server";

/*
 * Unit tests for the media actions that need no file processing: upload preparation (type,
 * size, work, storage budget; the browser receives only the private original path and the
 * administrator's own token), alternative text (original and its derived copies only), the
 * PDF download switch and attaching a cover or PDF. Finalisation (bytes, decoding, derived
 * files) is exercised by e2e-auth/media.spec.ts against real Storage; RLS by pgTAP.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/lib/media/image", () => ({
  checkImage: vi.fn(),
  deriveImages: vi.fn(),
  sha256Hex: vi.fn(),
}));
vi.mock("@/lib/media/pdf/inspect", () => ({ inspectPdfIsolated: vi.fn() }));
vi.mock("@/lib/env", () => ({
  readPublicEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_unit-test-placeholder",
  }),
}));
const updateTag = vi.fn();
const refresh = vi.fn();
vi.mock("next/cache", () => ({
  updateTag: (tag: string) => updateTag(tag),
  refresh: () => refresh(),
}));

type Result = { data: unknown; error: { code?: string } | null };
let signedIn = true;
let used: number | null = 0;
let rpcResult: Result = { data: null, error: null };
let row: unknown = null;
/** The works that a list query finds (the works with a given cover). */
let list: Result = { data: [], error: null };
let updateError: { code?: string } | null = null;
const calls: unknown[][] = [];
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<Result>>(
  async () => rpcResult,
);
function from(table: string) {
  calls.push(["from", table]);
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "update", "eq", "is"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  builder.in = async (...args: unknown[]) => {
    calls.push(["in", ...args]);
    return { error: updateError };
  };
  builder.maybeSingle = async () => ({ data: row });
  builder.then = (resolve: (value: Result) => unknown) => Promise.resolve(list).then(resolve);
  return builder;
}
const supabase = { rpc, from };
vi.mock("./server", async () => {
  const actual = await vi.importActual<typeof MediaServer>("./server");
  return {
    ...actual,
    adminSession: async () => (signedIn ? { supabase, token: "admin-own-token" } : null),
    storageUsed: async () => used,
  };
});

const { prepareMediaUpload, saveAltText, setPdfDownload, setWorkMedia } = await import("./actions");
const { SESSION_ENDED } = await import("./server");

const workId = "11111111-1111-4111-8111-111111111111";
const mediaId = "22222222-2222-4222-8222-222222222222";
const MiB = 1024 * 1024;
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  signedIn = true;
  used = 0;
  rpcResult = { data: null, error: null };
  row = { id: workId };
  updateError = null;
  list = { data: [], error: null };
});

describe("prepareMediaUpload", () => {
  const image = { filename: "placeholder.png", type: "image/png", bytes: MiB, workId: null };

  it("needs the administrator", async () => {
    signedIn = false;
    expect(await prepareMediaUpload(image)).toEqual({ ok: false, error: SESSION_ENDED });
  });

  it("returns a fresh id, the private original path and the administrator's own token", async () => {
    const result = await prepareMediaUpload(image);
    if (!result.ok) throw new Error(result.error);
    expect(result.ext).toBe("png");
    expect(result.contentType).toBe("image/png");
    expect(result.upload.url).toBe(
      `http://127.0.0.1:54321/storage/v1/object/media-private/originals/${result.id}.png`,
    );
    expect(result.upload.token).toBe("admin-own-token");
    const second = await prepareMediaUpload(image);
    expect(second.ok && second.id).not.toBe(result.id);
  });

  it("refuses types that are not accepted, whatever the name says", async () => {
    for (const [filename, type] of [
      ["page.html", "text/html"],
      ["logo.svg", "image/svg+xml"],
      ["x.constructor", ""],
      ["x", "toString"],
    ]) {
      const result = await prepareMediaUpload({ ...image, filename, type });
      expect(result.ok).toBe(false);
    }
  });

  it("refuses an image over the limit and a PDF without a work", async () => {
    expect((await prepareMediaUpload({ ...image, bytes: 16 * MiB })).ok).toBe(false);
    expect(
      await prepareMediaUpload({
        filename: "a.pdf",
        type: "application/pdf",
        bytes: MiB,
        workId: null,
      }),
    ).toEqual({ ok: false, error: "A PDF belongs to a work. Choose the work first." });
  });

  it("refuses a work that is gone or in Trash", async () => {
    row = null;
    expect(await prepareMediaUpload({ ...image, workId })).toEqual({
      ok: false,
      error: "That work was not found (or is in Trash).",
    });
    expect(calls).toContainEqual(["is", "deleted_at", null]);
  });

  it("refuses when storage use is unknown or the budget would be passed", async () => {
    used = null;
    expect((await prepareMediaUpload(image)).ok).toBe(false);
    used = 899 * MiB;
    const full = await prepareMediaUpload({ ...image, bytes: 2 * MiB });
    expect(full.ok === false && full.error).toMatch(/^Not enough storage left/);
  });
});

describe("saveAltText", () => {
  it("saves on the original and every derived copy, nothing else", async () => {
    row = { id: mediaId, role: "original", variants: { webp: [{ id: "d1" }, { id: "d2" }] } };
    expect(await saveAltText({}, form({ id: mediaId, altNe: " नमुना ", altEn: "" }))).toEqual({
      done: "Alternative text saved.",
    });
    expect(calls).toContainEqual(["update", { alt_text_ne: "नमुना", alt_text_en: null }]);
    expect(calls).toContainEqual(["in", "id", [mediaId, "d1", "d2"]]);
    expect(updateTag).not.toHaveBeenCalled(); // no work has it as its cover
  });

  it("COVER-02: every work with this cover is refreshed for readers, and no other", async () => {
    row = { id: mediaId, role: "original", variants: { webp: [{ id: "d1" }] } };
    list = {
      data: [
        { id: "w1", slug: "placeholder-one" },
        { id: "w2", slug: "placeholder-two" },
      ],
      error: null,
    };
    expect(await saveAltText({}, form({ id: mediaId, altNe: "", altEn: "x" }))).toEqual({
      done: "Alternative text saved.",
    });
    expect(calls).toContainEqual(["eq", "cover_media_id", mediaId]);
    expect(updateTag.mock.calls.flat()).toEqual([
      "work:w1",
      "work-slug:placeholder-one",
      "work:w2",
      "work-slug:placeholder-two",
    ]);
  });

  it("COVER-02: saves nothing when the works to refresh are not known, or the save fails", async () => {
    const failed = { error: "The alternative text could not be saved. Try again." };
    row = { id: mediaId, role: "original", variants: null };
    list = { data: null, error: { code: "XX000" } };
    expect(await saveAltText({}, form({ id: mediaId, altNe: "", altEn: "x" }))).toEqual(failed);
    expect(calls.some(([name]) => name === "update")).toBe(false);
    list = { data: [{ id: "w1", slug: "placeholder-one" }], error: null };
    updateError = { code: "XX000" };
    expect(await saveAltText({}, form({ id: mediaId, altNe: "", altEn: "x" }))).toEqual(failed);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("refuses a derived file or an unknown id", async () => {
    row = { id: mediaId, role: "derived", variants: null };
    expect(await saveAltText({}, form({ id: mediaId, altNe: "x", altEn: "" }))).toEqual({
      error: "That file was not found.",
    });
    row = null;
    expect(await saveAltText({}, form({ id: mediaId, altNe: "x", altEn: "" }))).toEqual({
      error: "That file was not found.",
    });
  });
});

describe("setPdfDownload and setWorkMedia", () => {
  it("download switch: expires the work's pages; a missing work is explained", async () => {
    rpcResult = { data: "placeholder-work", error: null };
    expect(await setPdfDownload({}, form({ workId, allowed: "true" }))).toEqual({
      done: "Readers may download the PDF.",
    });
    expect(updateTag.mock.calls).toEqual([[`work:${workId}`], ["work-slug:placeholder-work"]]);
    rpcResult = { data: null, error: { code: "P0002" } };
    expect(await setPdfDownload({}, form({ workId, allowed: "false" }))).toEqual({
      error: "That work was not found.",
    });
  });

  it("a cover that is not this work's image is explained; an empty choice removes it", async () => {
    rpcResult = { data: null, error: { code: "23514" } };
    expect(await setWorkMedia({}, form({ workId, slot: "cover", mediaId }))).toEqual({
      error: "A cover must be an image of this work or a shared image.",
    });
    rpcResult = { data: "placeholder-work", error: null };
    expect(await setWorkMedia({}, form({ workId, slot: "pdf", mediaId: "" }))).toEqual({
      done: "PDF removed.",
    });
    expect(rpc).toHaveBeenLastCalledWith("set_work_media", {
      p_work_id: workId,
      p_slot: "pdf",
      p_media_id: null,
    });
  });
});
