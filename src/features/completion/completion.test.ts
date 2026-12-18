import { describe, expect, it } from "vitest";
import { completionChoiceSchema, parseCompletion } from "./completion";

describe("parseCompletion (D5)", () => {
  it("reads the two stored states", () => {
    expect(parseCompletion("ongoing")).toBe("ongoing");
    expect(parseCompletion("complete")).toBe("complete");
  });

  it("treats not set, a missing field (before migration 18) and anything else as not set", () => {
    expect(parseCompletion(null)).toBeNull();
    expect(parseCompletion(undefined)).toBeNull();
    expect(parseCompletion("")).toBeNull();
    expect(parseCompletion("Complete")).toBeNull();
    expect(parseCompletion("finished")).toBeNull();
    expect(parseCompletion(1)).toBeNull();
  });
});

describe("completionChoiceSchema", () => {
  it("accepts the two states and unset only", () => {
    for (const value of ["ongoing", "complete", "unset"]) {
      expect(completionChoiceSchema.safeParse(value).success).toBe(true);
    }
    for (const value of ["", "none", null, "complete "]) {
      expect(completionChoiceSchema.safeParse(value).success).toBe(false);
    }
  });
});
