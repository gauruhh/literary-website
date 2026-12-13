import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as MediaServer from "@/features/media/server";

/*
 * Unit tests for the manga import actions that need no file processing: preparation (limits,
 * a manga or illustrated chapter of this work only, storage budget; fresh ids and private
 * paths) and the confirmation of the imported appearance. Finalisation, the security boundary
 * that re-checks every uploaded file, is exercised end to end by e2e-auth (manga import) and
 * its allow-list by the model's unit tests.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/lib/media/image", () => ({ checkImage: vi.fn() }));
vi.mock("@/lib/env", () => ({
  readPublicEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_unit-test-placeholder",
  }),
}));
const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh: () => refresh() }));

let signedIn = true;
let used: number | null = 0;
let chapter: unknown = null;
let rpcError: { code?: string } | null = null;
const calls: unknown[][] = [];
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<unknown>>(async () => ({
  error: rpcError,
}));
function from() {
  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      calls.push([column, value]);
      return builder;
    },
    maybeSingle: async () => ({ data: chapter }),
  };
  return builder;
}
vi.mock("@/features/media/server", async () => {
  const actual = await vi.importActual<typeof MediaServer>("@/features/media/server");
  return {
    ...actual,
    adminSession: async () =>
      signedIn ? { supabase: { rpc, from }, token: "admin-own-token" } : null,
    storageUsed: async () => used,
  };
});

const { confirmMangaImport, prepareMangaImport } = await import("./actions");
const { SESSION_ENDED } = await import("@/features/media/server");

const workId = "11111111-1111-4111-8111-111111111111";
const sectionId = "22222222-2222-4222-8222-222222222222";
const request = {
  workId,
  sectionId,
  format: "html",
  bytes: 1000,
  pageBytes: [100, 200],
  styleBytes: 50,
};
const mangaChapter = (kind = "manga", extra: Record<string, unknown> = {}) => ({
  id: sectionId,
  deleted_at: null,
  works: { kind, deleted_at: null },
  work_section_drafts: { title: "Placeholder chapter", version: 1 },
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  signedIn = true;
  used = 0;
  chapter = mangaChapter();
  rpcError = null;
});

describe("prepareMangaImport", () => {
  it("needs the administrator", async () => {
    signedIn = false;
    expect(await prepareMangaImport(request)).toEqual({ ok: false, error: SESSION_ENDED });
  });

  it("returns fresh ids, the private original path and derived JSON paths", async () => {
    const result = await prepareMangaImport(request);
    if (!result.ok) throw new Error(result.error);
    expect(result.originalPath).toBe(`originals/${result.originalId}.html`);
    expect(result.pages).toHaveLength(2);
    for (const page of result.pages) expect(page.path).toBe(`derived/${page.id}.json`);
    expect(result.style.path).toBe(`derived/${result.style.id}.json`);
    const ids = new Set([result.originalId, result.style.id, ...result.pages.map((p) => p.id)]);
    expect(ids.size).toBe(4);
    expect(result.upload).toEqual({
      base: "http://127.0.0.1:54321/storage/v1/object/media-private/",
      apikey: "sb_publishable_unit-test-placeholder",
      token: "admin-own-token",
    });
    expect(calls).toContainEqual(["work_id", workId]);
  });

  it("refuses imports over the limits and formats other than HTML and SVG", async () => {
    for (const change of [
      { bytes: 6 * 1024 * 1024 },
      { pageBytes: [] },
      { pageBytes: Array(501).fill(1) },
      { format: "pdf" },
    ]) {
      expect((await prepareMangaImport({ ...request, ...change })).ok).toBe(false);
    }
  });

  it("only a manga or illustrated chapter of this work, not in Trash", async () => {
    const refusal = {
      ok: false,
      error: "This chapter was not found, is in Trash, or is not a manga chapter.",
    };
    chapter = null;
    expect(await prepareMangaImport(request)).toEqual(refusal);
    chapter = mangaChapter("story");
    expect(await prepareMangaImport(request)).toEqual(refusal);
    chapter = mangaChapter("manga", { deleted_at: "2026-12-13T00:00:00Z" });
    expect(await prepareMangaImport(request)).toEqual(refusal);
    chapter = mangaChapter("manga", { works: { kind: "manga", deleted_at: "2026-12-13" } });
    expect(await prepareMangaImport(request)).toEqual(refusal);
    chapter = mangaChapter("illustrated");
    expect((await prepareMangaImport(request)).ok).toBe(true);
  });

  it("refuses when storage use is unknown or the budget would be passed", async () => {
    used = null;
    expect((await prepareMangaImport(request)).ok).toBe(false);
    used = 900 * 1024 * 1024;
    const full = await prepareMangaImport(request);
    expect(full.ok === false && full.error).toMatch(/^Not enough storage left/);
  });
});

describe("confirmMangaImport", () => {
  const form = (acknowledge: boolean) => {
    const data = new FormData();
    data.set("sectionId", sectionId);
    data.set("version", "3");
    if (acknowledge) data.set("acknowledge", "on");
    return data;
  };

  it("passes the version and the acknowledgement to the database", async () => {
    expect(await confirmMangaImport({}, form(true))).toEqual({
      done: "Imported appearance confirmed.",
    });
    expect(rpc).toHaveBeenCalledWith("confirm_manga_import", {
      p_section_id: sectionId,
      p_expected_version: 3,
      p_acknowledge_warnings: true,
    });
  });

  it("explains unacknowledged warnings and a changed chapter", async () => {
    rpcError = { code: "22023" };
    expect(await confirmMangaImport({}, form(false))).toEqual({
      error: "Review the warnings and tick the box to acknowledge them first.",
    });
    rpcError = { code: "PT409" };
    expect((await confirmMangaImport({}, form(true))).error).toMatch(/^The chapter changed/);
    expect(refresh).not.toHaveBeenCalled();
  });
});
