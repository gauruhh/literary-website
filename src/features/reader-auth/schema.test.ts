import { describe, expect, it } from "vitest";
import {
  afterConfirm,
  displayNameSchema,
  messageForAuthError,
  newPasswordFormSchema,
  newPasswordSchema,
  nextPathSchema,
  signInSchema,
  emailAnswer,
  signUpSchema,
  THEME_SYNC_COOKIE,
  withLocale,
} from "./schema";
import { themeScript } from "@/components/layout/ThemeScript";

describe("newPasswordSchema (mirrors the Auth policy)", () => {
  it("needs 12 characters with lower case, upper case and a digit", () => {
    expect(newPasswordSchema.safeParse("Placeholder12").success).toBe(true);
    expect(newPasswordSchema.safeParse("Short1Aa").success).toBe(false);
    expect(newPasswordSchema.safeParse("alllowercase123").success).toBe(false);
    expect(newPasswordSchema.safeParse("ALLUPPERCASE123").success).toBe(false);
    expect(newPasswordSchema.safeParse("NoDigitsAtAllHere").success).toBe(false);
    expect(newPasswordSchema.safeParse(`Aa1${"x".repeat(254)}`).success).toBe(false);
  });

  it("requires both new-password fields to match", () => {
    const base = { locale: "ne", password: "Placeholder12" };
    expect(newPasswordFormSchema.safeParse({ ...base, confirm: "Placeholder12" }).success).toBe(
      true,
    );
    const differ = newPasswordFormSchema.safeParse({ ...base, confirm: "Placeholder13" });
    expect(differ.success).toBe(false);
    expect(differ.error?.issues[0]?.path).toEqual(["confirm"]);
  });
});

describe("displayNameSchema", () => {
  it("normalises to NFC and trims, keeping Devanagari joiners", () => {
    expect(displayNameSchema.parse("  पाठक  ")).toBe("पाठक");
    expect(displayNameSchema.parse("क्‍ष")).toBe("क्‍ष");
    expect(displayNameSchema.parse("é")).toBe("é");
  });

  it("refuses empty, long and invisible-trick names", () => {
    for (const bad of ["", "   ", "x".repeat(61), "a​b", "a‮b", "a\u0007b"]) {
      expect(displayNameSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("nextPathSchema (no open redirect)", () => {
  it("accepts same-site paths under a locale", () => {
    for (const ok of [
      "/ne",
      "/en/account",
      "/ne/works/placeholder-slug",
      "/en/account?welcome=1",
    ]) {
      expect(nextPathSchema.safeParse(ok).success).toBe(true);
    }
  });

  it("refuses other sites, schemes and tricks", () => {
    for (const bad of [
      "https://example.org/",
      "//example.org/ne",
      "/ne//example.org",
      "/\\example.org",
      "/admin",
      "/fr/account",
      "javascript:alert(1)",
      "/ne/<script>",
    ]) {
      expect(nextPathSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("sign-up and sign-in input", () => {
  const signUp = {
    locale: "en",
    email: " Reader@Example.ORG ",
    password: "Placeholder12",
    displayName: "Placeholder reader",
    website: "",
  };

  it("normalises the address", () => {
    expect(signUpSchema.parse(signUp).email).toBe("reader@example.org");
    expect(signInSchema.parse({ locale: "ne", email: "A@B.co", password: "x" }).email).toBe(
      "a@b.co",
    );
  });

  it("refuses a filled honeypot and an unknown locale", () => {
    expect(signUpSchema.safeParse({ ...signUp, website: "http://spam" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...signUp, locale: "fr" }).success).toBe(false);
  });
});

describe("messageForAuthError (no account enumeration)", () => {
  it("tells apart only rate limiting and the password rule", () => {
    expect(messageForAuthError({ status: 429 }, "signInFailed")).toBe("rateLimited");
    expect(messageForAuthError({ code: "over_email_send_rate_limit" }, "resetSent")).toBe(
      "rateLimited",
    );
    expect(messageForAuthError({ code: "weak_password" }, "checkEmail")).toBe("passwordRule");
    expect(messageForAuthError({ code: "user_already_exists" }, "checkEmail")).toBe("checkEmail");
    expect(messageForAuthError({ code: "invalid_credentials" }, "signInFailed")).toBe(
      "signInFailed",
    );
    expect(messageForAuthError({ code: "email_not_confirmed" }, "signInFailed")).toBe(
      "signInFailed",
    );
  });
});

describe("afterConfirm", () => {
  it("sends recovery links to the new-password form", () => {
    expect(afterConfirm("recovery", "en")).toBe("/en/account/new-password");
    expect(afterConfirm("signup", "ne")).toBe("/ne/account?welcome=1");
  });
});

describe("emailAnswer (no account enumeration at sign-up and reset)", () => {
  it("answers a re-send limit for the same address exactly like success", () => {
    for (const success of ["checkEmail", "resetSent"] as const) {
      const ok = emailAnswer(null, success);
      expect(ok).toEqual({ ok: true, message: success });
      expect(emailAnswer({ status: 429, code: "over_email_send_rate_limit" }, success)).toEqual(ok);
      expect(emailAnswer({ status: 422, code: "user_already_exists" }, success)).toEqual(ok);
      expect(emailAnswer({ status: 422, code: "email_exists" }, success)).toEqual(ok);
    }
  });

  it("tells apart only the password rule and a general request limit", () => {
    expect(emailAnswer({ status: 422, code: "weak_password" }, "checkEmail")).toEqual({
      ok: false,
      message: "passwordRule",
    });
    expect(emailAnswer({ status: 429, code: "over_request_rate_limit" }, "resetSent")).toEqual({
      ok: false,
      message: "rateLimited",
    });
  });
});

describe("withLocale (the account's language at sign-in)", () => {
  it("swaps only the leading locale segment", () => {
    expect(withLocale("/en/works/a-poem", "ne")).toBe("/ne/works/a-poem");
    expect(withLocale("/ne/account?welcome=1", "en")).toBe("/en/account?welcome=1");
    expect(withLocale("/ne", "en")).toBe("/en");
    expect(withLocale("/en/ne/x", "en")).toBe("/en/ne/x");
    expect(withLocale("/nepal", "en")).toBe("/nepal");
  });
});

describe("theme hand-off at sign-in (FR-18)", () => {
  it("ThemeScript reads and deletes the same cookie the sign-in sets", () => {
    expect(themeScript).toContain(`${THEME_SYNC_COOKIE}=(light|dark|system)`);
    expect(themeScript).toContain(`${THEME_SYNC_COOKIE}=; Max-Age=0`);
  });
});
