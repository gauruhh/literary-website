import { describe, expect, it } from "vitest";
import { PLACEHOLDER_DOC } from "@/lib/content/doc/fixtures";
import { createWorkSchema, parseDraftInput, slugSchema, titleSchema } from "./schema";

const workId = "11111111-1111-4111-8111-111111111111";

describe("work inputs", () => {
  it("accepts a Nepali title as written, normalised to NFC", () => {
    expect(titleSchema.parse("नमुना शीर्षक — placeholder")).toBe("नमुना शीर्षक — placeholder");
    expect(titleSchema.parse("Résumé")).toBe("Résumé");
  });

  it("rejects empty, padded, overlong or control-character titles", () => {
    for (const title of ["", " padded", "padded ", "x".repeat(301), "line\nbreak"]) {
      expect(titleSchema.safeParse(title).success).toBe(false);
    }
  });

  it("accepts only database-valid slugs", () => {
    expect(slugSchema.parse(" First-Rain ")).toBe("first-rain");
    for (const slug of ["", "two--hyphens", "-lead", "trail-", "नेपाली", "a/b", "x".repeat(121)]) {
      expect(slugSchema.safeParse(slug).success).toBe(false);
    }
  });

  it("allows only the forms the single-document editor supports", () => {
    const base = { lang: "ne", title: "x", slug: "x" };
    expect(createWorkSchema.safeParse({ ...base, kind: "poem" }).success).toBe(true);
    expect(createWorkSchema.safeParse({ ...base, kind: "manga" }).success).toBe(false);
    expect(createWorkSchema.safeParse({ ...base, kind: "poem", lang: "fr" }).success).toBe(false);
  });
});

describe("parseDraftInput (the save action's only input check, ST-12)", () => {
  it("accepts a valid draft", () => {
    const result = parseDraftInput({
      workId,
      title: "नमुना",
      doc: JSON.stringify(PLACEHOLDER_DOC),
    });
    expect(result).toMatchObject({ ok: true, workId, title: "नमुना" });
  });

  it("rejects a document with a node outside the allow-list", () => {
    const tampered = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }, { type: "iframe" }],
    };
    expect(parseDraftInput({ workId, title: "x", doc: JSON.stringify(tampered) })).toEqual({
      ok: false,
      error: "The text contains content the editor does not allow, so it was not saved.",
    });
  });

  it("rejects a javascript: link smuggled into a draft", () => {
    const tampered = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "x",
              marks: [{ type: "link", attrs: { href: "javascript:alert(document.cookie)" } }],
            },
          ],
        },
      ],
    };
    expect(parseDraftInput({ workId, title: "x", doc: JSON.stringify(tampered) }).ok).toBe(false);
  });

  it("rejects a bad work id, a bad title or a non-string document", () => {
    expect(parseDraftInput({ workId: "1 or 1=1", title: "x", doc: "{}" }).ok).toBe(false);
    expect(parseDraftInput({ workId, title: " x", doc: "{}" })).toEqual({
      ok: false,
      error: "Remove spaces at the start or end of the title.",
    });
    expect(parseDraftInput({ workId, title: "x", doc: { type: "doc" } }).ok).toBe(false);
    expect(parseDraftInput(null).ok).toBe(false);
  });
});
