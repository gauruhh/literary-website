import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as MediaServer from "./server";
import type { MediaUse } from "./uses";

/*
 * Unit tests for deleting a file of the library (P7-7 F): only a file that nothing uses, never
 * when that could not be established, rows before stored files, and nothing half done. The checks
 * themselves run against the real database in e2e-auth/media-library.spec.ts.
 */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/media/image", () => ({}));
vi.mock("@/lib/media/pdf/inspect", () => ({}));
vi.mock("next/cache", () => ({ updateTag: vi.fn(), refresh: vi.fn() }));
class Redirect extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));

const steps: string[] = [];
const id = "22222222-2222-4222-8222-222222222222";
const copy = "33333333-3333-4333-8333-333333333333";
let signedIn = true;
let uses: MediaUse[] | null = [];
let deleteError: { code: string } | null = null;
let details: { private_path: string }[] = [];
let left: string[] = [];

vi.mock("./queries", () => ({ listMedia: async () => [{ id, derived: [{ id: copy }] }] }));
vi.mock("./uses", () => ({
  usesOf: async (original: string, prepared: string) => {
    // Manga pages name the prepared copy: without it their use would go unseen.
    expect([original, prepared]).toEqual([id, copy]);
    return uses;
  },
}));
vi.mock("@/lib/media/storage-rest", () => ({
  removeObjects: async (_token: string, paths: string[]) => {
    steps.push(`files ${paths.join()}`);
    return left;
  },
}));
const supabase = {
  rpc: async () => ({ data: details, error: null }),
  from: () => ({
    delete: () => ({
      in: async (_column: string, ids: string[]) => {
        steps.push(`rows ${ids.join()}`);
        return { error: deleteError };
      },
    }),
  }),
};
vi.mock("./server", async () => ({
  ...(await vi.importActual<typeof MediaServer>("./server")),
  adminSession: async () => (signedIn ? { supabase, token: "t" } : null),
}));

const { deleteMedia } = await import("./actions");
const { SESSION_ENDED } = await import("./server");
const remove = (value = id) => {
  const data = new FormData();
  data.set("id", value);
  return deleteMedia({}, data);
};
const use: MediaUse = {
  id: "w",
  type: "work",
  title: "Placeholder",
  lang: "en",
  inTrash: true,
  as: ["in a saved version"],
};

beforeEach(() => {
  steps.length = 0;
  signedIn = true;
  uses = [];
  deleteError = null;
  details = [{ private_path: "originals/a.png" }, { private_path: "derived/b.webp" }];
  left = [];
});

describe("deleteMedia", () => {
  it("removes the rows in one statement, then the stored files", async () => {
    await expect(remove()).rejects.toThrow("/admin/media?deleted=1");
    expect(steps).toEqual([`rows ${id},${copy}`, "files originals/a.png,derived/b.webp"]);
  });

  it("says when part of the file stayed in storage", async () => {
    left = ["derived/b.webp"];
    await expect(remove()).rejects.toThrow("/admin/media?deleted=partly");
  });

  it("touches nothing without the administrator, or for an unknown file", async () => {
    signedIn = false;
    expect(await remove()).toEqual({ error: SESSION_ENDED });
    signedIn = true;
    expect(await remove("not-an-id")).toHaveProperty("error");
    expect((await remove(copy)).error).toContain("not found");
    expect(steps).toEqual([]);
  });

  it("touches nothing while anything uses it, or when that is not known", async () => {
    uses = [use];
    expect((await remove()).error).toContain("still used");
    uses = null;
    expect((await remove()).error).toContain("could not be checked");
    expect(steps).toEqual([]);
  });

  it("touches nothing when the file's records are incomplete", async () => {
    details = details.slice(1);
    expect((await remove()).error).toContain("Nothing was changed");
    expect(steps).toEqual([]);
  });

  it("keeps the stored files when the database refuses", async () => {
    deleteError = { code: "23503" };
    expect((await remove()).error).toContain("still used");
    expect(steps).toEqual([`rows ${id},${copy}`]);
  });
});
