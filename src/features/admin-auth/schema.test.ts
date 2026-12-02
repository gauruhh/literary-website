import { describe, expect, it } from "vitest";
import {
  authMessages,
  messageForAuthError,
  signInSchema,
  totpCodeSchema,
  verifyTotpSchema,
} from "./schema";

describe("signInSchema", () => {
  it("normalises the email and accepts any password length up to the bound", () => {
    expect(signInSchema.parse({ email: "  Author@Example.ORG ", password: "x" })).toEqual({
      email: "author@example.org",
      password: "x",
    });
  });

  it("rejects malformed or oversized input", () => {
    expect(signInSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
    expect(signInSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
    expect(signInSchema.safeParse({ email: "a@b.co", password: "x".repeat(257) }).success).toBe(
      false,
    );
    expect(signInSchema.safeParse({ email: null, password: null }).success).toBe(false);
  });
});

describe("TOTP code", () => {
  it("accepts six digits, allowing the spaces apps show", () => {
    expect(totpCodeSchema.parse("123456")).toBe("123456");
    expect(totpCodeSchema.parse("123 456")).toBe("123456");
    expect(totpCodeSchema.parse("123-456")).toBe("123456");
  });

  it("rejects anything else", () => {
    for (const code of ["12345", "1234567", "abcdef", "١٢٣٤٥٦", "१२३४५६", ""]) {
      expect(totpCodeSchema.safeParse(code).success).toBe(false);
    }
  });

  it("requires a factor id that is a UUID", () => {
    expect(verifyTotpSchema.safeParse({ factorId: "../../factors", code: "123456" }).success).toBe(
      false,
    );
    expect(
      verifyTotpSchema.safeParse({
        factorId: "11111111-1111-4111-8111-111111111111",
        code: "123456",
      }).success,
    ).toBe(true);
  });
});

describe("messageForAuthError", () => {
  it("never reveals why a sign-in failed, except rate limiting", () => {
    const fallback = authMessages.signInFailed;
    expect(messageForAuthError({ status: 400, code: "invalid_credentials" }, fallback)).toBe(
      fallback,
    );
    expect(messageForAuthError({ status: 400, code: "email_not_confirmed" }, fallback)).toBe(
      fallback,
    );
    expect(messageForAuthError({ status: 429 }, fallback)).toBe(authMessages.rateLimited);
    expect(messageForAuthError({ code: "over_request_rate_limit" }, fallback)).toBe(
      authMessages.rateLimited,
    );
    expect(messageForAuthError(null, fallback)).toBe(fallback);
  });
});
