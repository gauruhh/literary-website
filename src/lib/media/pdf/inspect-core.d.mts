export type PdfRefusal =
  | "malformed"
  | "encrypted"
  | "too_many_pages"
  | "javascript"
  | "actions"
  | "attachments"
  | "xfa"
  | "multimedia"
  | "active_content"
  | "timeout"
  | "too_complex";

export type PdfInspection =
  { ok: true; pages: number; links: number } | { ok: false; reason: PdfRefusal; pages?: number };

export function inspectPdf(data: Uint8Array, limits: { maxPages: number }): Promise<PdfInspection>;
