import { describe, expect, it } from "vitest";
import { keyCounts, keyProblem } from "./key-rules";

// Placeholder keys only (never a real key).
const work = { slug: "placeholder-work", title: "Placeholder Title" };

describe("keyCounts", () => {
  it("counts characters and UTF-8 bytes after NFC", () => {
    expect(keyCounts("abc")).toEqual({ chars: 3, bytes: 3 });
    expect(keyCounts("कख")).toEqual({ chars: 2, bytes: 6 });
    expect(keyCounts("é")).toEqual({ chars: 1, bytes: 2 });
  });
});

describe("keyProblem (mirrors private.check_access_key)", () => {
  it("accepts 12 characters and refuses 11", () => {
    expect(keyProblem("Short-key-12", work)).toBeNull();
    expect(keyProblem("Short-key-1", work)).toBe("tooShort");
  });
  it("refuses more than 72 bytes instead of truncating", () => {
    expect(keyProblem(`abcde1${"x".repeat(66)}`, work)).toBeNull();
    expect(keyProblem(`abcde1${"x".repeat(67)}`, work)).toBe("tooLong");
  });
  it("counts a Devanagari character as 3 bytes: 24 fit, 25 do not", () => {
    expect(keyProblem(`कखगघङ१${"क".repeat(18)}`, work)).toBeNull();
    expect(keyProblem(`कखगघङ१${"क".repeat(19)}`, work)).toBe("tooLong");
  });
  it("refuses weak keys", () => {
    expect(keyProblem("abcabcabcabc", work)).toBe("tooFewDistinct");
    expect(keyProblem("123456789012", work)).toBe("oneKind");
    expect(keyProblem("x-placeholder-work-1", work)).toBe("containsWork");
    expect(keyProblem(" Leading-space-1", work)).toBe("spaces");
    expect(keyProblem("", work)).toBe("empty");
  });
});
