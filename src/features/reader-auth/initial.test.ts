import { describe, expect, it } from "vitest";
import { initialOf } from "./initial";

describe("initialOf (header badge)", () => {
  it("takes the first letter, upper-cased", () => {
    expect(initialOf("placeholder reader")).toBe("P");
  });
  it("keeps a whole Devanagari cluster, never a broken half", () => {
    expect(initialOf("क्षितिज नमुना")).toBe("क्षि");
    expect(initialOf("नमुना")).toBe("न");
  });
  it("ignores surrounding space and has no initial for an empty name", () => {
    expect(initialOf("  ana ")).toBe("A");
    expect(initialOf("")).toBeNull();
    expect(initialOf("   ")).toBeNull();
    expect(initialOf(null)).toBeNull();
  });
});
