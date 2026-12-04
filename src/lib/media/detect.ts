import type { AcceptedMime } from "@/config/media";

/**
 * Recognises a file from its first bytes (its "magic number"), ignoring the file name and the
 * type the browser declared. This is only the first gate: every image is then fully decoded
 * and every PDF parsed (src/lib/media/image.ts, src/lib/media/pdf/), so a file that merely
 * starts with the right bytes is still refused.
 *
 * Returns an accepted type, or a short name for what it looks like instead (for the error
 * message), or "unknown".
 */
export type Detected =
  | { ok: true; mime: AcceptedMime }
  | { ok: false; looksLike: "html" | "svg" | "gif" | "heic" | "tiff" | "bmp" | "zip" | "unknown" };

const ascii = (bytes: Uint8Array, start: number, text: string) =>
  text.split("").every((char, i) => bytes[start + i] === char.charCodeAt(0));

/** ISO BMFF brands (major plus compatible) from an `ftyp` box at the start of the file. */
function ftypBrands(bytes: Uint8Array): string[] | null {
  if (bytes.length < 16 || !ascii(bytes, 4, "ftyp")) return null;
  const size = ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0;
  const end = Math.min(size, bytes.length);
  if (size < 16) return null;
  const brands: string[] = [];
  const brand = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  brands.push(brand(8));
  for (let at = 16; at + 4 <= end; at += 4) brands.push(brand(at));
  return brands;
}

export function detectFileType(bytes: Uint8Array): Detected {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ok: true, mime: "image/jpeg" };
  }
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, i) => bytes[i] === value)
  ) {
    return { ok: true, mime: "image/png" };
  }
  if (bytes.length >= 12 && ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP")) {
    return { ok: true, mime: "image/webp" };
  }
  const brands = ftypBrands(bytes);
  if (brands) {
    if (brands.includes("avif") || brands.includes("avis")) return { ok: true, mime: "image/avif" };
    if (brands.some((b) => ["heic", "heix", "hevc", "heim", "heis", "mif1"].includes(b))) {
      return { ok: false, looksLike: "heic" };
    }
    return { ok: false, looksLike: "unknown" };
  }
  // PDF: the header may follow up to 1024 bytes of junk (PDF 32000-1 annex H); we accept it
  // only at the very start, as every normal writer produces.
  if (ascii(bytes, 0, "%PDF-")) return { ok: true, mime: "application/pdf" };

  if (ascii(bytes, 0, "GIF87a") || ascii(bytes, 0, "GIF89a"))
    return { ok: false, looksLike: "gif" };
  if (ascii(bytes, 0, "II*\0") || ascii(bytes, 0, "MM\0*")) return { ok: false, looksLike: "tiff" };
  if (ascii(bytes, 0, "BM")) return { ok: false, looksLike: "bmp" };
  if (ascii(bytes, 0, "PK\u0003\u0004")) return { ok: false, looksLike: "zip" };

  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, 512))
    .trimStart()
    .toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) {
    return { ok: false, looksLike: "svg" };
  }
  if (/^<(!doctype html|html|head|body|script|meta|iframe)\b/.test(head)) {
    return { ok: false, looksLike: "html" };
  }
  return { ok: false, looksLike: "unknown" };
}
