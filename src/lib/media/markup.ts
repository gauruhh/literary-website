/**
 * Identifies an HTML or SVG manga original from its bytes (M5 checkpoint 3). Both must be
 * UTF-8. An SVG must not declare a DOCTYPE or entities (no entity expansion, ever). The file
 * name and declared type are not trusted.
 */
export type MarkupDetected = { ok: true; format: "html" | "svg" } | { ok: false; error: string };

export function detectMarkup(bytes: Uint8Array): MarkupDetected {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, error: "The file is not UTF-8 text, so it is not an HTML or SVG file." };
  }
  const head = text
    .replace(/^﻿/, "")
    .trimStart()
    .slice(0, 4096)
    .replace(/^(?:<!--[\s\S]*?-->\s*)+/, "")
    .toLowerCase();
  const isSvg = head.startsWith("<svg") || (head.startsWith("<?xml") && /<svg[\s>]/.test(head));
  if (isSvg) {
    if (/<!doctype|<!entity/i.test(text)) {
      return {
        ok: false,
        error:
          "The SVG declares a DOCTYPE or entities, which are not accepted. Save it again as plain SVG.",
      };
    }
    return { ok: true, format: "svg" };
  }
  if (/^<(?:!doctype html|html|head|body)[\s>]/.test(head)) return { ok: true, format: "html" };
  return { ok: false, error: "The file is not an HTML page or an SVG drawing." };
}
