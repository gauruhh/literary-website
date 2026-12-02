import { describe, expect, it } from "vitest";
import { toLocaleDigits } from "./digits";

describe("toLocaleDigits", () => {
  it("converts to Devanagari digits for Nepali", () => {
    expect(toLocaleDigits(1, "ne")).toBe("१");
    expect(toLocaleDigits(2026, "ne")).toBe("२०२६");
    expect(toLocaleDigits("07", "ne")).toBe("०७");
  });

  it("leaves other locales untouched", () => {
    expect(toLocaleDigits(2026, "en")).toBe("2026");
  });
});
