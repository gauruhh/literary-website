/**
 * Media limits and processing settings: the ONE place to change them (Phase 3 M5 checkpoint 2,
 * owner decisions 2026-12-04; docs/plans/phase-3-m5-checkpoint-2-proposal.md section 7).
 *
 * The limits are deliberately conservative. They must stay within:
 * - the `media-private` bucket limit (50 MB, migration 6) and the Supabase Free plan's global
 *   file limit (50 MB);
 * - the planned Vercel functions: 2 GB memory, 300 s maximum duration on Hobby. Files never
 *   pass through a function's request body (4.5 MB limit): the browser uploads the original
 *   straight to Storage under the administrator's own session, and the server reads it back.
 *
 * Raising a limit needs the owner's approval and a check against both lists above.
 */

const MiB = 1024 * 1024;

export const mediaLimits = {
  image: {
    /** Largest accepted image original. */
    maxBytes: 15 * MiB,
    /** Largest decoded image (width × height); checked from the header before decoding. */
    maxPixels: 30_000_000,
    /** Longest accepted side, so a thin 1 × 30 000 000 strip cannot pass the pixel check. */
    maxSide: 20_000,
  },
  pdf: {
    maxBytes: 25 * MiB,
    maxPages: 500,
  },
  /**
   * Reader avatars (Phase 5 C2b): optional. The browser shrinks a chosen photo first (Server
   * Actions accept 1 MB); the server accepts at most `maxBytes` and `maxSide`, then re-encodes
   * every avatar itself to a `size` × `size` WebP without metadata (the bucket's own limit is
   * 1 MiB too).
   */
  avatar: {
    maxBytes: 900 * 1024,
    maxSide: 4096,
    size: 256,
    types: ["image/jpeg", "image/png", "image/webp"],
  },
  /**
   * Pictures sent with a request for help (owner, 2026-12-28): three of 5 MB. The server draws
   * each one anew, at most `side` pixels long, without metadata; the sent file is never stored.
   */
  support: {
    maxFiles: 3,
    maxBytes: 5 * MiB,
    side: 2400,
    types: ["image/jpeg", "image/png", "image/webp"],
  },
} as const;

/** Formats accepted as originals in this checkpoint (HTML and SVG wait for the importer). */
export const acceptedOriginals = {
  "image/jpeg": { kind: "image", ext: "jpg" },
  "image/png": { kind: "image", ext: "png" },
  "image/webp": { kind: "image", ext: "webp" },
  "image/avif": { kind: "image", ext: "avif" },
  "application/pdf": { kind: "pdf", ext: "pdf" },
} as const;

export type AcceptedMime = keyof typeof acceptedOriginals;
export type UploadKind = (typeof acceptedOriginals)[AcceptedMime]["kind"];

export const imageVariants = {
  /** Owner-approved widths (px). Never wider than the original; see variantWidths(). */
  widths: [480, 960, 1600] as const,
  /**
   * Lossy WebP settings. Every width is also encoded losslessly and the smaller file kept
   * (src/lib/media/image-core.ts). Measured on fabricated line art with small lettering
   * (proposal section 8): quality 86 with smartSubsample gives 39–41 dB PSNR against an exact
   * resize; line art normally ends up lossless (pixel-exact).
   */
  webp: { quality: 86, alphaQuality: 100, smartSubsample: true, effort: 4 },
  /** Effort of the lossless attempt (fastest; it only has to beat the lossy file's size). */
  losslessEffort: 1,
} as const;

export const processingLimits = {
  /** Uploads processed at the same time per server instance; others wait in line. */
  concurrency: 1,
  /** Uploads allowed to wait; beyond this the server answers "busy, try again". */
  queue: 2,
  /** Longest image decode and resize pipeline (sharp's own timeout, per pipeline). */
  imageTimeoutSeconds: 45,
  /** Longest PDF inspection; the worker thread is terminated after this. */
  pdfTimeoutMs: 45_000,
  /** JavaScript heap of the PDF worker thread (MB). */
  pdfWorkerHeapMb: 512,
  /** libvips threads per pipeline (bounds CPU and memory on a 1 vCPU function). */
  imageThreads: 1,
} as const;

export const storageBudget = {
  /**
   * Total Storage the media pipeline may fill, across every bucket: the Free plan's 1 GB
   * minus a reserve for avatars and growth. Uploads that would pass it are refused before any
   * processing, and again before derived files are written.
   */
  maxBytes: 900 * MiB,
  /** Derived images of one original are estimated at this share of its size before upload. */
  derivedEstimate: 1,
} as const;

/**
 * HTML/SVG manga import (Phase 3 M5 checkpoint 3, owner approval 2026-12-04;
 * docs/plans/phase-3-m5-checkpoint-3-proposal.md section 2). Checked in the browser for early
 * messages and again on the server, which is the boundary. Consistent with the approved M5
 * requirements: HTML originals ≤ 5 MB (plan 2.2), ≤ 500 pages and a chapter document ≤ 2 MB
 * (migration 10, `is_manga_doc`), embedded images within the checkpoint 2 image limits.
 */
export const mangaImportLimits = {
  originalMaxBytes: 5 * MiB,
  maxPages: 500,
  maxNodesPerPage: 20_000,
  maxNodesPerImport: 200_000,
  maxDepth: 64,
  maxPathData: 200 * 1024,
  maxPathDataPerPage: 2 * MiB,
  maxTextLength: 10_000,
  maxAttributeLength: 2_000,
  /**
   * Embedded `data:` PNG/JPEG/WebP images, decoded size. They live inside their page file
   * (≤ 2 MB), so 1 MB each (corrected from the proposal's 5 MB, which could never fit).
   */
  maxEmbeddedImageBytes: 1 * MiB,
  maxCssRules: 2_000,
  maxCssDeclarations: 20_000,
  maxPageFileBytes: 2 * MiB,
  maxStyleFileBytes: 1 * MiB,
} as const;
