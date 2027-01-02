import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for saving a reader's name and picture together (owner's account design,
 * 2026-12-26): everything is checked before anything is written, the stored picture is always
 * the server's own, and only the caller's own row is named. Fabricated values only.
 */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
const updateTag = vi.fn();
vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag }));
class Redirect extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
const READER = "77777777-7777-4777-8777-777777777777";
let viewer: { userId: string; isAdmin: boolean } | null;
vi.mock("@/lib/auth/claims", () => ({ viewerFromClaims: () => viewer }));

let ageDue: boolean;
let uploadError: { message: string } | null;
let rows: { id: string }[];
const upload = vi.fn<(path: string, bytes: Buffer) => Promise<object>>(async () => ({
  error: uploadError,
}));
const removeFiles = vi.fn<(paths: string[]) => Promise<object>>(async () => ({ error: null }));
const update = vi.fn<(values: object) => object>(() => ({
  eq: (column: string, id: string) => {
    expect([column, id]).toEqual(["id", READER]);
    return { select: async () => ({ data: rows, error: null }) };
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: {} } }) },
    rpc: () => ({ maybeSingle: async () => ({ data: { age: ageDue } }) }),
    storage: { from: () => ({ upload, remove: removeFiles }) },
    from: (table: string) =>
      table === "comments"
        ? { select: () => ({ eq: async () => ({ data: [{ work_id: "w" }, { work_id: "w" }] }) }) }
        : { update },
  }),
}));

const { saveProfile } = await import("./profile-actions");
const save = (displayName: string, avatar?: File) => {
  const data = new FormData();
  data.set("locale", "en");
  data.set("displayName", displayName);
  if (avatar) data.set("avatar", avatar);
  return saveProfile({}, data);
};
const png = async () =>
  new File(
    [
      new Uint8Array(
        await sharp({ create: { width: 600, height: 400, channels: 3, background: "#a03020" } })
          .withExif({ IFD0: { Copyright: "Placeholder hidden detail" } })
          .png()
          .toBuffer(),
      ),
    ],
    "placeholder.png",
    { type: "image/png" },
  );

beforeEach(() => {
  vi.clearAllMocks();
  viewer = { userId: READER, isAdmin: false };
  ageDue = false;
  uploadError = null;
  rows = [{ id: READER }];
});

describe("saveProfile", () => {
  it("saves the name alone and leaves the picture as it is", async () => {
    // A form without a chosen file sends an empty one.
    expect(await save("Placeholder reader", new File([], ""))).toEqual({
      ok: true,
      message: "saved",
    });
    expect(update).toHaveBeenCalledExactlyOnceWith({ display_name: "Placeholder reader" });
    expect(upload).not.toHaveBeenCalled();
    // The comment lists that show the old name go, each once.
    expect(updateTag).toHaveBeenCalledTimes(1);
  });

  it("asks for the age declaration first and writes nothing", async () => {
    ageDue = true;
    await expect(save("Placeholder reader", await png())).rejects.toThrow("/en/account/terms");
    expect(upload).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("stores its own small picture without the file's details, in the reader's own folder", async () => {
    expect(await save("Placeholder reader", await png())).toMatchObject({ ok: true });
    const [path, bytes] = upload.mock.calls[0]!;
    expect(path).toBe(`${READER}/avatar.webp`);
    const stored = await sharp(bytes).metadata();
    expect([stored.format, stored.width, stored.height]).toEqual(["webp", 256, 256]);
    expect(stored.exif).toBeUndefined();
    expect(bytes.toString("latin1")).not.toContain("Placeholder hidden detail");
    expect(update).toHaveBeenCalledExactlyOnceWith({
      display_name: "Placeholder reader",
      avatar_path: path,
    });
    expect(removeFiles.mock.calls[0]![0]).not.toContain(path);
  });

  it("writes nothing at all when the name or the picture is refused", async () => {
    expect(await save("   ", await png())).toEqual({ message: "invalidInput" });
    const text = new Uint8Array(Buffer.from("text"));
    for (const [type, body] of [
      ["image/png", text],
      ["image/svg+xml", text],
      ["image/png", new Uint8Array(12 * 1024 * 1024)],
    ] as const) {
      expect(await save("Placeholder reader", new File([body], "x", { type }))).toEqual({
        message: "avatarInvalid",
      });
    }
    expect(upload).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("says so when storing fails, and then leaves the name too", async () => {
    uploadError = { message: "x" };
    expect(await save("Placeholder reader", await png())).toEqual({ message: "failed" });
    expect(update).not.toHaveBeenCalled();
    uploadError = null;
    rows = [];
    expect(await save("Placeholder reader")).toEqual({ message: "failed" });
  });

  it("sends the signed out, and the administrator, away without writing", async () => {
    for (const other of [null, { userId: READER, isAdmin: true }]) {
      viewer = other;
      await expect(save("Placeholder reader", await png())).rejects.toThrow("/en/account/sign-in");
    }
    expect(upload).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});
