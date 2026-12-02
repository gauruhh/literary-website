import { describe, expect, it } from "vitest";
import { base32Decode, hotp, msUntilNextStep, totp } from "../support/totp";

// RFC 6238 Appendix B (SHA-1): the ASCII key "12345678901234567890".
const RFC_KEY_BASE32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("TOTP test helper (RFC 6238)", () => {
  it("decodes base32", () => {
    expect(base32Decode(RFC_KEY_BASE32).toString("ascii")).toBe("12345678901234567890");
    expect(base32Decode("gezd gnbv").toString("ascii")).toBe("12345");
    expect(() => base32Decode("1!")).toThrow();
  });

  it.each([
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
  ])("matches the RFC vector at T=%i", (seconds, expected) => {
    expect(totp(RFC_KEY_BASE32, seconds * 1000, 8)).toBe(expected);
  });

  it("produces 6-digit codes by default and computes step boundaries", () => {
    expect(totp(RFC_KEY_BASE32, 59_000)).toBe("287082");
    expect(hotp(base32Decode(RFC_KEY_BASE32), 0)).toBe("755224"); // RFC 4226 Appendix D
    expect(msUntilNextStep(59_000)).toBe(1_000);
    expect(msUntilNextStep(60_000)).toBe(30_000);
  });
});
