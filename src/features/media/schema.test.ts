import { describe, expect, it } from "vitest";
import { mediaLimits } from "@/config/media";
import {
  altTextSchema,
  attachSchema,
  claimedType,
  cleanFilename,
  finalizeUploadSchema,
  formatBytes,
  PDF_REFUSALS,
  pdfDownloadSchema,
  prepareUploadSchema,
  sizeLimitError,
} from "./schema";

const id = "11111111-1111-4111-8111-111111111111";

describe("claimedType", () => {
  it("trusts an accepted declared type first", () => {
    expect(claimedType("anything.bin", "image/png")).toBe("image/png");
    expect(claimedType("x", "application/pdf")).toBe("application/pdf");
  });

  it("falls back to the extension, case-insensitively", () => {
    expect(claimedType("Scan.JPEG", "")).toBe("image/jpeg");
    expect(claimedType("a.b.webp", "application/octet-stream")).toBe("image/webp");
  });

  it("refuses HTML, SVG, unknown and extension-less files", () => {
    expect(claimedType("page.html", "text/html")).toBeNull();
    expect(claimedType("logo.svg", "image/svg+xml")).toBeNull();
    expect(claimedType("archive.zip", "")).toBeNull();
    expect(claimedType("README", "")).toBeNull();
  });

  it("does not inherit properties of the lookup object", () => {
    expect(claimedType("x.constructor", "")).toBeNull();
    expect(claimedType("x", "toString")).toBeNull();
  });
});

describe("sizeLimitError", () => {
  it("accepts files at the limit and refuses one byte more", () => {
    expect(sizeLimitError("image", mediaLimits.image.maxBytes)).toBeNull();
    expect(sizeLimitError("image", mediaLimits.image.maxBytes + 1)).toMatch(
      /^This image is 15\.0 MB\. The limit is 15\.0 MB\.$/,
    );
    expect(sizeLimitError("pdf", mediaLimits.pdf.maxBytes)).toBeNull();
    expect(sizeLimitError("pdf", mediaLimits.pdf.maxBytes + 1)).toContain("This PDF is");
  });
});

describe("formatBytes", () => {
  it("never shows 0 KB and switches to MB at 1 MiB", () => {
    expect(formatBytes(1)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("2 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
  });
});

describe("cleanFilename", () => {
  it("removes path separators and control characters", () => {
    expect(cleanFilename("../../etc/passwd")).toBe("....etcpasswd");
    expect(cleanFilename("a\\b\u0000c\u001f\u007fd.png")).toBe("abcd.png");
    expect(cleanFilename("line\nbreak.jpg")).toBe("linebreak.jpg");
  });

  it("normalises to NFC and trims", () => {
    const decomposed = "  क़.png "; // क + nukta, composes to क़
    expect(cleanFilename(decomposed)).toBe("क़.png".normalize("NFC"));
  });

  it("keeps at most 255 characters without splitting a code point", () => {
    const name = "😀".repeat(300);
    const clean = cleanFilename(name);
    expect([...clean]).toHaveLength(255);
    expect(clean).toBe("😀".repeat(255));
  });

  it("never returns an empty name", () => {
    expect(cleanFilename("")).toBe("untitled");
    expect(cleanFilename(" /\\\u0000 ")).toBe("untitled");
  });
});

describe("upload inputs", () => {
  it("prepare: positive whole byte counts and a uuid or null work", () => {
    const ok = { filename: "a.png", type: "image/png", bytes: 10, workId: id };
    expect(prepareUploadSchema.safeParse(ok).success).toBe(true);
    expect(prepareUploadSchema.safeParse({ ...ok, workId: null }).success).toBe(true);
    expect(prepareUploadSchema.safeParse({ ...ok, bytes: 0 }).success).toBe(false);
    expect(prepareUploadSchema.safeParse({ ...ok, bytes: 1.5 }).success).toBe(false);
    expect(prepareUploadSchema.safeParse({ ...ok, workId: "not-a-uuid" }).success).toBe(false);
    expect(prepareUploadSchema.safeParse({ ...ok, filename: "" }).success).toBe(false);
  });

  it("finalize: only the accepted extensions", () => {
    const ok = { id, ext: "png", filename: "a.png", workId: null };
    expect(finalizeUploadSchema.safeParse(ok).success).toBe(true);
    for (const ext of ["html", "svg", "PNG", "exe"]) {
      expect(finalizeUploadSchema.safeParse({ ...ok, ext }).success).toBe(false);
    }
  });
});

describe("alt text", () => {
  it("normalises, trims and stores empty as null", () => {
    const parsed = altTextSchema.parse({ id, altNe: "  क़ ", altEn: "   " });
    expect(parsed.altNe).toBe("क़".normalize("NFC"));
    expect(parsed.altEn).toBeNull();
  });

  it("refuses more than 1,000 characters", () => {
    const result = altTextSchema.safeParse({ id, altNe: "a".repeat(1001), altEn: "" });
    expect(result.success).toBe(false);
  });
});

describe("attach and download inputs", () => {
  it("attach: an empty media id detaches", () => {
    expect(attachSchema.parse({ workId: id, slot: "cover", mediaId: "" }).mediaId).toBeNull();
    expect(attachSchema.parse({ workId: id, slot: "pdf", mediaId: id }).mediaId).toBe(id);
    expect(attachSchema.safeParse({ workId: id, slot: "avatar", mediaId: id }).success).toBe(false);
  });

  it("download permission is an explicit true or false", () => {
    expect(pdfDownloadSchema.parse({ workId: id, allowed: "true" }).allowed).toBe(true);
    expect(pdfDownloadSchema.parse({ workId: id, allowed: "false" }).allowed).toBe(false);
    expect(pdfDownloadSchema.safeParse({ workId: id, allowed: "yes" }).success).toBe(false);
  });
});

describe("PDF refusals", () => {
  it("every refusal has a non-empty explanation", () => {
    for (const message of Object.values(PDF_REFUSALS)) expect(message.length).toBeGreaterThan(20);
    expect(PDF_REFUSALS.too_many_pages).toContain(String(mediaLimits.pdf.maxPages));
  });
});
