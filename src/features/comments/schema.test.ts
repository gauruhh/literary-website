import { describe, expect, it } from "vitest";
import { commentError, postCommentSchema, reportCommentSchema } from "./schema";
import { commentLang } from "./text";

const workId = "00000000-0000-4000-8000-000000000001";

describe("comment inputs (Phase 5 C4)", () => {
  it("keeps the text exactly, only NFC-normalised", () => {
    const body = "  Placeholder\n\n  line two  ";
    expect(postCommentSchema.parse({ workId, body }).body).toBe(body);
    expect(postCommentSchema.parse({ workId, body: "é" }).body).toBe("é");
  });

  it("refuses blank, overlong and honeypot-filled comments", () => {
    expect(postCommentSchema.safeParse({ workId, body: "  \n " }).success).toBe(false);
    expect(postCommentSchema.safeParse({ workId, body: "x".repeat(4001) }).success).toBe(false);
    expect(postCommentSchema.safeParse({ workId, body: "x", website: "spam" }).success).toBe(false);
    expect(postCommentSchema.safeParse({ workId: "x", body: "x" }).success).toBe(false);
  });

  it("needs a short report reason", () => {
    const base = { workId, commentId: workId };
    expect(reportCommentSchema.safeParse({ ...base, reason: " " }).success).toBe(false);
    expect(reportCommentSchema.safeParse({ ...base, reason: "x".repeat(501) }).success).toBe(false);
  });

  it("maps database answers to reader messages, never the database text", () => {
    expect(commentError("PT429")).toBe("rateLimited");
    expect(commentError("23514")).toBe("rejected");
    expect(commentError("42501")).toBe("notAllowed");
    expect(commentError("XX000")).toBe("failed");
    expect(commentError(undefined)).toBe("failed");
  });

  it("marks mostly Devanagari comments as Nepali", () => {
    expect(commentLang("नमस्ते, यो प्लेसहोल्डर हो")).toBe("ne");
    expect(commentLang("Placeholder comment")).toBeUndefined();
    expect(commentLang("Placeholder नमस्ते")).toBeUndefined();
    expect(commentLang("123 !!")).toBeUndefined();
  });
});
