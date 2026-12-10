import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  animatedWebp,
  jpegWithMetadata,
  lineArtPng,
  photoLike,
  pngBomb,
  transparentPng,
} from "../../../tests/support/media-fixtures";
import { checkImage, deriveImages, makeAvatar, sha256Hex, variantWidths } from "./image-core";

/* Fabricated images only (tests/support/media-fixtures.ts). */

describe("variantWidths: approved widths, never enlarged", () => {
  it.each([
    [4000, [480, 960, 1600]],
    [1600, [480, 960, 1600]],
    [1200, [480, 960, 1200]],
    [1000, [480, 960]], // within 10 % of 960: no near-duplicate
    [960, [480, 960]],
    [700, [480, 700]],
    [480, [480]],
    [300, [300]], // small image: one copy at its own size, never upscaled
    [1, [1]],
  ])("%i px wide → %j", (width, expected) => {
    expect(variantWidths(width)).toEqual(expected);
  });
});

describe("checkImage: validates decoded content", () => {
  it("accepts each supported format", async () => {
    for (const [format, mime] of [
      ["jpeg", "image/jpeg"],
      ["png", "image/png"],
      ["webp", "image/webp"],
      ["avif", "image/avif"],
    ] as const) {
      const result = await checkImage(await photoLike(320, 200, format), mime);
      expect(result, format).toEqual({ ok: true, width: 320, height: 200, hasAlpha: false });
    }
  });

  it("refuses contents that do not match the detected type", async () => {
    const png = await photoLike(64, 64, "png");
    expect(await checkImage(png, "image/jpeg")).toMatchObject({ ok: false });
    expect(await checkImage(png, "image/avif")).toMatchObject({ ok: false });
  });

  it("refuses truncated images", async () => {
    for (const format of ["jpeg", "png", "webp"] as const) {
      const full = await photoLike(600, 400, format);
      const cut = full.subarray(0, Math.floor(full.length * 0.6));
      const mime = `image/${format}` as const;
      expect(await checkImage(cut, mime), format).toEqual({
        ok: false,
        error: expect.stringMatching(/damaged or cut short/),
      });
    }
  });

  it("refuses random bytes behind a valid signature", async () => {
    const fake = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(4096, 7),
    ]);
    expect(await checkImage(fake, "image/png")).toMatchObject({ ok: false });
  });

  it("refuses decompression bombs from the header, without decoding", async () => {
    const bomb = pngBomb(); // 6000 × 6000 = 36 MP, about 100 KB
    expect(bomb.length).toBeLessThan(400_000);
    const started = performance.now();
    expect(await checkImage(bomb, "image/png")).toEqual({
      ok: false,
      error: expect.stringMatching(/6000 × 6000 pixels\. The limit is 30 megapixels/),
    });
    const giant = pngBomb(20_000, 1); // 400 MP declared
    expect(await checkImage(giant, "image/png")).toMatchObject({ ok: false });
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  it("refuses a very long thin strip under the pixel limit", async () => {
    const strip = await sharp({
      create: { width: 25_000, height: 2, channels: 3, background: "#fff" },
    })
      .png()
      .toBuffer();
    expect(await checkImage(strip, "image/png")).toMatchObject({ ok: false });
  });

  it("refuses animated images", async () => {
    expect(await checkImage(await animatedWebp(), "image/webp")).toEqual({
      ok: false,
      error: expect.stringMatching(/Animated/),
    });
  });

  it("reports the displayed size of an EXIF-rotated photo", async () => {
    expect(await checkImage(await jpegWithMetadata(1200, 600), "image/jpeg")).toEqual({
      ok: true,
      width: 600,
      height: 1200,
      hasAlpha: false,
    });
  });
});

describe("deriveImages", { timeout: 60_000 }, () => {
  it("never changes the original's bytes", async () => {
    const original = await photoLike(2000, 1500);
    const before = sha256Hex(original);
    await deriveImages(original, 2000);
    expect(sha256Hex(original)).toBe(before);
  });

  it("makes WebP at the approved widths, keeping the aspect ratio and never cropping", async () => {
    const derived = await deriveImages(await photoLike(4000, 3000), 4000);
    expect(derived.map((d) => [d.width, d.height])).toEqual([
      [480, 360],
      [960, 720],
      [1600, 1200],
    ]);
    for (const d of derived) {
      const meta = await sharp(d.bytes).metadata();
      expect(meta.format).toBe("webp");
      expect(meta.width).toBe(d.width);
      expect(d.sha256).toBe(sha256Hex(d.bytes));
    }
  });

  it("does not upscale small images", async () => {
    const derived = await deriveImages(await photoLike(300, 200, "png"), 300);
    expect(derived.map((d) => [d.width, d.height])).toEqual([[300, 200]]);
  });

  it("applies the EXIF orientation, then removes all metadata", async () => {
    const original = await jpegWithMetadata(1200, 600);
    const source = await sharp(original).metadata();
    expect(source.orientation).toBe(6);
    expect(source.exif).toBeDefined();
    expect(source.icc).toBeDefined();
    expect(source.xmp).toBeDefined();

    const derived = await deriveImages(original, 600);
    expect(derived.map((d) => [d.width, d.height])).toEqual([
      [480, 960],
      [600, 1200],
    ]);
    for (const d of derived) {
      const meta = await sharp(d.bytes).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.icc).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(meta.iptc).toBeUndefined();
      expect(meta.orientation).toBeUndefined();
      expect(d.bytes.includes(Buffer.from("PLACEHOLDER"))).toBe(false);
      expect(d.bytes.includes(Buffer.from("GPS"))).toBe(false);
      // Displayed upright: the black quarter (left of the sideways original) is now on top.
      const { data, info } = await sharp(d.bytes).raw().toBuffer({ resolveWithObject: true });
      const at = (x: number, y: number) => data[(y * info.width + x) * info.channels]!;
      expect(at(Math.floor(info.width / 2), 5)).toBeLessThan(40);
      expect(at(Math.floor(info.width / 2), info.height - 5)).toBeGreaterThan(160);
    }
  });

  it("keeps transparency", async () => {
    const [d] = await deriveImages(await transparentPng(800, 400), 800);
    const { data, info } = await sharp(d!.bytes).raw().toBuffer({ resolveWithObject: true });
    expect(info.channels).toBe(4);
    const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3]!;
    expect(alpha(10, 10)).toBe(0);
    expect(alpha(info.width - 10, 10)).toBe(255);
  });

  it("keeps fine lines and small lettering readable (fabricated line art)", async () => {
    const width = 2400;
    const original = await lineArtPng(width, 3400);
    const derived = await deriveImages(original, width);
    const largest = derived[derived.length - 1]!;
    expect(largest.width).toBe(1600);
    // Compare with a lossless resize to the same size: the WebP encoding itself must lose
    // very little (PSNR well above 30 dB, the usual threshold for visible artefacts).
    const reference = await sharp(original)
      .resize({ width: 1600, kernel: "lanczos3" })
      .greyscale()
      .raw()
      .toBuffer();
    const encoded = await sharp(largest.bytes).greyscale().raw().toBuffer();
    let squared = 0;
    for (let i = 0; i < reference.length; i += 1) squared += (reference[i]! - encoded[i]!) ** 2;
    const psnr = 10 * Math.log10((255 * 255) / (squared / reference.length));
    expect(psnr).toBeGreaterThan(32);
  });
});

describe("makeAvatar: the server's own small WebP, never the upload (Phase 5 C2b)", () => {
  it("re-encodes to a 256 px square WebP without metadata", async () => {
    const result = await makeAvatar(await jpegWithMetadata(), "image/jpeg");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.bytes).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", 256, 256]);
    expect([meta.exif, meta.xmp, meta.iptc, meta.icc]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("refuses a type mismatch, an oversized side, animation and a decompression bomb", async () => {
    expect((await makeAvatar(await photoLike(320, 200, "png"), "image/jpeg")).ok).toBe(false);
    expect((await makeAvatar(await photoLike(5000, 10, "png"), "image/png")).ok).toBe(false);
    expect((await makeAvatar(await animatedWebp(), "image/webp")).ok).toBe(false);
    expect((await makeAvatar(await pngBomb(), "image/png")).ok).toBe(false);
  });

  it("refuses more than the avatar byte limit before decoding", async () => {
    expect((await makeAvatar(Buffer.alloc(901 * 1024), "image/png")).ok).toBe(false);
  });
});
