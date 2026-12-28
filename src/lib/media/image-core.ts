import { createHash } from "node:crypto";
import sharp, { type Metadata, type SharpOptions } from "sharp";
import { imageVariants, mediaLimits, processingLimits, type AcceptedMime } from "@/config/media";

/*
 * Image validation and derived images (Phase 3 M5 checkpoint 2). Server-only: imported only
 * through src/lib/media/image.ts (marked `server-only`) and the unit tests; ESLint forbids
 * importing `sharp` anywhere else.
 *
 * - The original is never changed: its bytes are stored as uploaded, fingerprinted with
 *   SHA-256.
 * - Validation decodes the whole image (a valid header is not enough), refusing truncated or
 *   corrupt data, animations, unsupported formats and anything over the pixel limits, which
 *   are checked from the header BEFORE decoding (decompression bombs never expand).
 * - Derived images: WebP at the approved widths, never enlarged and never cropped, oriented
 *   from EXIF first, converted to sRGB, transparency kept, and every piece of metadata
 *   (EXIF, GPS, XMP, IPTC, ICC) removed.
 */

// One libvips thread per pipeline and no operation cache: bounded CPU and memory on a 1 vCPU
// function. (This also applies to Next.js's own image optimiser in the same process.)
sharp.concurrency(processingLimits.imageThreads);
sharp.cache(false);

export type ImageCheck =
  { ok: true; width: number; height: number; hasAlpha: boolean } | { ok: false; error: string };

export type DerivedImage = {
  width: number;
  height: number;
  bytes: Buffer;
  sha256: string;
};

export const sha256Hex = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

const inputOptions = (): SharpOptions => ({
  limitInputPixels: mediaLimits.image.maxPixels,
  failOn: "warning", // the strictest level: truncated or damaged data is an error
  sequentialRead: true,
  animated: false,
  autoOrient: true,
});

/** sharp's format names for each accepted type (AVIF is HEIF with AV1 compression). */
function matchesType(
  mime: AcceptedMime,
  format: string | undefined,
  compression: string | undefined,
): boolean {
  switch (mime) {
    case "image/jpeg":
      return format === "jpeg";
    case "image/png":
      return format === "png";
    case "image/webp":
      return format === "webp";
    case "image/avif":
      return format === "heif" && compression === "av1";
    default:
      return false;
  }
}

const UNREADABLE = "The image could not be read completely. It may be damaged or cut short.";

/** Validates an image original whose first bytes said it is `mime`. */
export async function checkImage(bytes: Buffer, mime: AcceptedMime): Promise<ImageCheck> {
  let meta: Metadata;
  try {
    // Reads the header only: dimensions and format, no pixel decoding.
    meta = await sharp(bytes, { ...inputOptions(), limitInputPixels: false }).metadata();
  } catch {
    return { ok: false, error: UNREADABLE };
  }
  if (!matchesType(mime, meta.format, meta.compression)) {
    return { ok: false, error: "The file's contents do not match its image type." };
  }
  if ((meta.pages ?? 1) > 1) {
    return {
      ok: false,
      error: "Animated or multi-image files are not accepted. Upload one still image.",
    };
  }
  const { width, height } = meta;
  if (!width || !height) return { ok: false, error: UNREADABLE };
  const { maxPixels, maxSide } = mediaLimits.image;
  if (width * height > maxPixels || width > maxSide || height > maxSide) {
    const mp = (maxPixels / 1_000_000).toLocaleString("en-GB");
    return {
      ok: false,
      error: `The image is ${width} × ${height} pixels. The limit is ${mp} megapixels and ${maxSide.toLocaleString("en-GB")} pixels per side.`,
    };
  }
  try {
    // Decodes every pixel (streamed, so memory stays bounded) and fails on any damage.
    await sharp(bytes, inputOptions())
      .timeout({ seconds: processingLimits.imageTimeoutSeconds })
      .stats();
  } catch {
    return { ok: false, error: UNREADABLE };
  }
  // Orientation 5–8 turns the image by 90°: report the dimensions as it is displayed.
  const turned = (meta.orientation ?? 1) >= 5;
  return {
    ok: true,
    width: turned ? height : width,
    height: turned ? width : height,
    hasAlpha: Boolean(meta.hasAlpha),
  };
}

/**
 * A reader's avatar (Phase 5 C2b): validated like every image (whole decode, strict), within
 * the avatar limits, then re-encoded here: oriented, cropped to a centred square of
 * `mediaLimits.avatar.size` pixels, sRGB, WebP, every piece of metadata removed. The uploaded
 * bytes are never stored.
 */
export async function makeAvatar(
  bytes: Buffer,
  mime: AcceptedMime,
): Promise<{ ok: true; bytes: Buffer } | { ok: false }> {
  const { maxBytes, maxSide, size } = mediaLimits.avatar;
  if (bytes.byteLength > maxBytes) return { ok: false };
  const check = await checkImage(bytes, mime);
  if (!check.ok || check.width > maxSide || check.height > maxSide) return { ok: false };
  try {
    const out = await sharp(bytes, inputOptions())
      .timeout({ seconds: processingLimits.imageTimeoutSeconds })
      .resize({ width: size, height: size, fit: "cover", position: "centre" })
      .toColourspace("srgb")
      .webp({ quality: 80 })
      .toBuffer();
    return { ok: true, bytes: out };
  } catch {
    return { ok: false };
  }
}

/**
 * A picture sent with a request for help: validated like every image, then drawn anew (oriented,
 * sRGB, WebP, no metadata, nothing after the picture data). The uploaded bytes are never stored.
 */
export async function makeSupportPicture(
  bytes: Buffer,
  mime: AcceptedMime,
): Promise<{ ok: true; bytes: Buffer; width: number; height: number } | { ok: false }> {
  const { maxBytes, side, types } = mediaLimits.support;
  if (bytes.byteLength > maxBytes || !(types as readonly string[]).includes(mime)) {
    return { ok: false };
  }
  const check = await checkImage(bytes, mime);
  if (!check.ok) return { ok: false };
  try {
    const { data, info } = await sharp(bytes, inputOptions())
      .timeout({ seconds: processingLimits.imageTimeoutSeconds })
      .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
      .toColourspace("srgb")
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return data.byteLength > maxBytes
      ? { ok: false }
      : { ok: true, bytes: data, width: info.width, height: info.height };
  } catch {
    return { ok: false };
  }
}

/**
 * The widths to make for an image `width` pixels wide (as displayed): each approved width the
 * image reaches, plus the image's own width when it is narrower than the largest approved
 * width and more than 10 % wider than the largest one kept. Never larger than the original.
 */
export function variantWidths(width: number): number[] {
  const kept: number[] = imageVariants.widths.filter((w) => w <= width);
  const largest = imageVariants.widths[imageVariants.widths.length - 1]!;
  const top = kept[kept.length - 1];
  if (width < largest && (top === undefined || width > top * 1.1)) kept.push(width);
  return kept;
}

/**
 * Makes the derived WebP images of a validated original. Each width is encoded twice, lossy
 * (photographs, painted colour) and lossless (line art, lettering, screentone), and the
 * smaller file is kept: measured on fabricated line art, lossless is pixel-exact and about
 * 100 times smaller than lossy; on photographs lossy is about 60 times smaller.
 */
export async function deriveImages(bytes: Buffer, displayedWidth: number): Promise<DerivedImage[]> {
  const results: DerivedImage[] = [];
  for (const width of variantWidths(displayedWidth)) {
    const resized = await sharp(bytes, inputOptions())
      .timeout({ seconds: processingLimits.imageTimeoutSeconds })
      .resize({ width, withoutEnlargement: true, fit: "inside", kernel: "lanczos3" })
      .toColourspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });
    const raw = {
      raw: {
        width: resized.info.width,
        height: resized.info.height,
        channels: resized.info.channels,
      },
    };
    const encode = (lossless: boolean) =>
      sharp(resized.data, raw)
        .timeout({ seconds: processingLimits.imageTimeoutSeconds })
        .webp(
          lossless
            ? { lossless: true, effort: imageVariants.losslessEffort }
            : { ...imageVariants.webp },
        )
        .toBuffer();
    const lossy = await encode(false);
    const lossless = await encode(true);
    const data = lossless.length < lossy.length ? lossless : lossy;
    results.push({
      width: resized.info.width,
      height: resized.info.height,
      bytes: data,
      sha256: sha256Hex(data),
    });
  }
  return results;
}
