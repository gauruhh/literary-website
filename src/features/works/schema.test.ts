import { describe, expect, it } from "vitest";
import { PLACEHOLDER_DOC } from "@/lib/content/doc/fixtures";
import {
  createWorkSchema,
  parseCopyInput,
  parseDraftInput,
  restoreRevisionSchema,
  slugSchema,
  titleSchema,
} from "./schema";

const workId = "11111111-1111-4111-8111-111111111111";
const base = { workId, title: "x", doc: '{"type":"doc"}', expectedVersion: 3, mode: "autosave" };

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

  it("allows the editor's forms and, since M5, manga and illustrated works (not PDF works)", () => {
    const base = { lang: "ne", title: "x", slug: "x" };
    expect(createWorkSchema.safeParse({ ...base, kind: "poem" }).success).toBe(true);
    expect(createWorkSchema.safeParse({ ...base, kind: "manga" }).success).toBe(true);
    expect(createWorkSchema.safeParse({ ...base, kind: "illustrated" }).success).toBe(true);
    expect(createWorkSchema.safeParse({ ...base, kind: "pdf" }).success).toBe(false);
    expect(createWorkSchema.safeParse({ ...base, kind: "poem", lang: "fr" }).success).toBe(false);
  });
});

describe("parseDraftInput (the save action's only input check, ST-12)", () => {
  it("accepts a valid draft", () => {
    const result = parseDraftInput({
      ...base,
      title: "नमुना",
      doc: JSON.stringify(PLACEHOLDER_DOC),
    });
    expect(result).toMatchObject({
      ok: true,
      workId,
      title: "नमुना",
      expectedVersion: 3,
      mode: "autosave",
    });
  });

  it("rejects a document with a node outside the allow-list", () => {
    const tampered = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }, { type: "iframe" }],
    };
    expect(parseDraftInput({ ...base, doc: JSON.stringify(tampered) })).toEqual({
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
    expect(parseDraftInput({ ...base, doc: JSON.stringify(tampered) }).ok).toBe(false);
  });

  it("rejects a bad work id, a bad title or a non-string document", () => {
    expect(parseDraftInput({ ...base, workId: "1 or 1=1" }).ok).toBe(false);
    expect(parseDraftInput({ ...base, title: " x" })).toEqual({
      ok: false,
      error: "Remove spaces at the start or end of the title.",
    });
    expect(parseDraftInput({ ...base, doc: { type: "doc" } }).ok).toBe(false);
    expect(parseDraftInput({ ...base, expectedVersion: 0 }).ok).toBe(false);
    expect(parseDraftInput({ ...base, expectedVersion: 1.5 }).ok).toBe(false);
    expect(parseDraftInput({ ...base, mode: "publish" }).ok).toBe(false);
    expect(parseDraftInput(null).ok).toBe(false);
  });
});

describe("restore and keep-copy inputs", () => {
  it("validates ids and versions", () => {
    const revisionId = "22222222-2222-4222-8222-222222222222";
    expect(
      restoreRevisionSchema.safeParse({ workId, revisionId, expectedVersion: 2 }).success,
    ).toBe(true);
    expect(
      restoreRevisionSchema.safeParse({ workId, revisionId: "x", expectedVersion: 2 }).success,
    ).toBe(false);
    expect(
      restoreRevisionSchema.safeParse({ workId, revisionId, expectedVersion: -1 }).success,
    ).toBe(false);
  });

  it("keeps a copy only of an allowed document", () => {
    expect(parseCopyInput({ workId, title: "x", doc: JSON.stringify(PLACEHOLDER_DOC) }).ok).toBe(
      true,
    );
    expect(
      parseCopyInput({ workId, title: "x", doc: '{"type":"doc","content":[{"type":"iframe"}]}' })
        .ok,
    ).toBe(false);
  });
});
