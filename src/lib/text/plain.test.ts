import { describe, expect, it } from "vitest";
import { plainText } from "./plain";

const read = (value: string, max = 20) => plainText(max).safeParse(value).data ?? null;

describe("plainText: what a person wrote", () => {
  it("keeps words, marks and line breaks; one kind of break, NFC", () => {
    expect(read("a\r\nb\rc")).toBe("a\nb\nc");
    expect(read("  नमुना‍ “x” ")).toBe("  नमुना‍ “x” ");
    expect(read("é")).toBe("é");
  });
  it("drops only what nobody can see, and refuses nothing at all or too much", () => {
    expect(read("a\u0000b\u0007\tc")).toBe("ab\tc");
    expect(read(" \n ")).toBeNull();
    expect(read("x".repeat(21))).toBeNull();
    expect(read("x".repeat(20))).toHaveLength(20);
  });
});
