import { z } from "zod";
import { acceptedOriginals, mediaLimits, type AcceptedMime, type UploadKind } from "@/config/media";
import type { PdfRefusal } from "@/lib/media/pdf/inspect-core.mjs";

/*
 * Input rules and messages for the media panel (Phase 3 M5 checkpoint 2). The server checks
 * everything again: these early checks only spare the author a pointless upload.
 */

const MiB = 1024 * 1024;
export const formatBytes = (bytes: number) =>
  bytes >= MiB ? `${(bytes / MiB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const EXTENSIONS: Record<string, AcceptedMime> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  pdf: "application/pdf",
};

/** The accepted type a file claims (by declared type, else by extension), if any. */
export function claimedType(filename: string, declared: string): AcceptedMime | null {
  // Own properties only: "toString" or "x.constructor" must not match inherited members.
  if (Object.hasOwn(acceptedOriginals, declared)) return declared as AcceptedMime;
  const ext = /\.([a-z0-9]+)$/i.exec(filename)?.[1]?.toLowerCase();
  return ext && Object.hasOwn(EXTENSIONS, ext) ? EXTENSIONS[ext]! : null;
}

export const ACCEPT_ATTRIBUTE =
  ".jpg,.jpeg,.png,.webp,.avif,.pdf,image/jpeg,image/png,image/webp,image/avif,application/pdf";

export const NOT_ACCEPTED =
  "Only JPEG, PNG, WebP and AVIF images and PDF files can be uploaded. (HTML and SVG come later, with the importer.)";

export function sizeLimitError(kind: UploadKind, bytes: number): string | null {
  const max = kind === "image" ? mediaLimits.image.maxBytes : mediaLimits.pdf.maxBytes;
  if (bytes <= max) return null;
  return `This ${kind === "image" ? "image" : "PDF"} is ${formatBytes(bytes)}. The limit is ${formatBytes(max)}.`;
}

/** A stored file name: NFC, no control characters or path separators, at most 255 characters. */
export function cleanFilename(name: string): string {
  const clean = name
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f/\\]/g, "")
    .trim();
  return [...clean].slice(0, 255).join("") || "untitled";
}

const id = z.uuid();
const filename = z.string().min(1).max(1000);

export const prepareUploadSchema = z.object({
  filename,
  type: z.string().max(200),
  bytes: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  workId: id.nullable(),
});

export const finalizeUploadSchema = z.object({
  id,
  ext: z.enum(["jpg", "png", "webp", "avif", "pdf"]),
  filename,
  workId: id.nullable(),
});

const altText = z
  .string()
  .max(1000, "Alternative text is at most 1,000 characters.")
  .transform((value) => value.normalize("NFC").trim())
  .transform((value) => (value === "" ? null : value));

export const altTextSchema = z.object({ id, altNe: altText, altEn: altText });

export const deleteMediaSchema = z.object({ id });

export const attachSchema = z.object({
  workId: id,
  slot: z.enum(["cover", "pdf"]),
  mediaId: id.or(z.literal("")).transform((value) => (value === "" ? null : value)),
});

/** FR-11: whether readers may download a work's PDF. */
export const pdfDownloadSchema = z.object({
  workId: id,
  allowed: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const PDF_REFUSALS: Record<PdfRefusal, string> = {
  malformed: "The PDF could not be read completely. It may be damaged, cut short or not a PDF.",
  encrypted:
    "The PDF is encrypted or password-protected. Save an unprotected copy (without passwords or restrictions) and upload that.",
  too_many_pages: `The PDF has more than ${mediaLimits.pdf.maxPages} pages.`,
  javascript: "The PDF contains JavaScript. Save a copy without scripts or interactive form logic.",
  actions:
    "The PDF contains an action that opens programs, other files or non-web addresses, or runs when it opens. Only ordinary web and email links are allowed.",
  attachments: "The PDF contains attached files. Save a copy without attachments.",
  xfa: "The PDF contains an XFA form. Save it as an ordinary (flattened) PDF.",
  multimedia: "The PDF contains sound, video or 3D content. Save a copy without it.",
  active_content:
    "The PDF contains interactive or active content (for example scripts, form submission or embedded media). Save a plain copy.",
  timeout: "The PDF took too long to check. Try saving it again with a standard PDF writer.",
  too_complex:
    "The PDF is too complex to check safely. Try saving it again with a standard PDF writer.",
};
