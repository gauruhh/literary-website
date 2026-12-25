import { z } from "zod";
import { mangaImportLimits as L } from "@/config/media";

/*
 * The zod schemas of a chapter's document, for what the server receives and reads. Apart from
 * model.ts (P7-6 A): the reader needs only the plain checks there, and building these schemas in
 * the browser took about a fifth of its start-up time on a slow phone.
 */

/* ── The chapter document (`manga_doc`) as the application writes it ────────────────────── */

const uuid = z.uuid();

export const reportItemSchema = z
  .object({
    level: z.enum(["info", "warning"]),
    code: z.string().regex(/^[a-z0-9-]{1,40}$/),
    message: z.string().min(1).max(300),
    count: z.number().int().min(1).max(10_000_000),
  })
  .strict();
export type ReportItem = z.infer<typeof reportItemSchema>;

export const PAGE_RULES = ["data-page", "containers", "svg", "standalone-svg"] as const;
export type PageRule = (typeof PAGE_RULES)[number];

const pageId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const size = z.number().positive().max(100_000);
const altText = z.string().max(1000);

/** A vector page: a validated page tree (HTML/SVG import). */
export const treePageSchema = z
  .object({ id: pageId, tree: uuid, w: size.nullable(), h: size.nullable() })
  .strict();

/**
 * An image page: the WebP variants of one image original (never the original itself), in
 * ascending width, with the page's alt text copied from the media library when it was added.
 */
export const imagePageSchema = z
  .object({
    id: pageId,
    img: z
      .array(z.object({ id: uuid, w: z.number().int().positive().max(100_000) }).strict())
      .min(1)
      .max(8),
    w: size,
    h: size,
    alt: z.object({ ne: altText, en: altText }).strict(),
  })
  .strict();

/** A PDF page: page `n` of the served copy of a PDF original (drawn by pdf.js in the reader). */
export const pdfPageSchema = z
  .object({
    id: pageId,
    pdf: uuid,
    n: z.number().int().min(1).max(10_000),
    w: size.nullable(),
    h: size.nullable(),
  })
  .strict();

export const mangaPageSchema = z.union([treePageSchema, imagePageSchema, pdfPageSchema]);
export type MangaPageEntry = z.infer<typeof mangaPageSchema>;
export type TreePageEntry = z.infer<typeof treePageSchema>;
export type ImagePageEntry = z.infer<typeof imagePageSchema>;
export type PdfPageEntry = z.infer<typeof pdfPageSchema>;
export const mangaDocSchema = z
  .object({
    type: z.literal("manga"),
    pages: z.array(mangaPageSchema).max(L.maxPages),
    media: z.array(uuid).max(5000),
    style: uuid.nullable().optional(),
    import: z
      .object({
        original: uuid,
        filename: z.string().max(255),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
        format: z.enum(["html", "svg"]),
        rule: z.enum(PAGE_RULES),
        report: z.array(reportItemSchema).max(200),
        warnings: z.array(z.string().min(1).max(300)).max(200),
      })
      .strict()
      .optional(),
  })
  .strict();
export type MangaDoc = z.infer<typeof mangaDocSchema>;
