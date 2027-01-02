import { describe, expect, it } from "vitest";
import {
  afterConfirm,
  carriedReturn,
  displayNameSchema,
  messageForAuthError,
  newPasswordFormSchema,
  newPasswordSchema,
  nextPathSchema,
  readingReturn,
  returnBeforeSwitch,
  signInSchema,
  emailAnswer,
  signUpSchema,
  THEME_SYNC_COOKIE,
  withLocale,
  withReturn,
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
      "/en/../admin",
      "/en/works/%2e%2e/%2E%2E/admin",
      "/en/./account",
      "/en/works/..",
    ]) {
      expect(nextPathSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("readingReturn (AUTH-01: a work, a chapter, or a page for readers with an account)", () => {
  it("accepts public and protected reading pages in both languages", () => {
    for (const ok of [
      "/ne/works/placeholder",
      "/en/works/placeholder-work/c-1",
      "/en/account/read/placeholder",
      "/ne/account/read/placeholder/m-12",
      "/en/contact",
      "/ne/go/facebook",
      "/en/go/x",
      "/ne/go/whatsapp",
      "/en/go/instagram",
    ]) {
      expect(readingReturn(ok), ok).toBe(ok);
    }
  });

  it("drops everything else: other sites, pages, queries, fragments, encodings and types", () => {
    for (const bad of [
      "https://example.org/en/works/x",
      "//example.org/en/works/x",
      "/\\example.org",
      "/en/works//example.org",
      "/en/works/%2F%2Fexample.org",
      "/en/works/..",
      "/en/works/x/../../admin",
      "/en/works/x?key=placeholder",
      "/en/account/read/x?unlocked=1",
      "/en/works/x#start",
      "/en/works/x/y/z",
      "/en/works/x/",
      "/en/works/",
      "/en/works/X",
      "/en/works/x\n",
      "/fr/works/x",
      "/admin/works/x",
      "/en/account",
      "/en/account/export",
      "/en/search",
      "/en/go",
      "/en/go/",
      "/en/go/elsewhere",
      "/en/go/facebook/",
      "/en/go/facebook?to=https://example.org",
      "/en/go/facebook/https://example.org",
      "/en/go/https://example.org",
      "/go/facebook",
      "/fr/go/facebook",
      "/en/contact/x",
      "/en/contact?message=x",
      "javascript:alert(1)",
      `/en/works/${"x".repeat(121)}`,
      "",
      undefined,
      null,
      ["/en/works/x"],
    ]) {
      expect(readingReturn(bad), String(bad)).toBeUndefined();
    }
  });

  it("travels inside the account address, and is read from nowhere else", () => {
    const inside = withReturn("/en/account?welcome=1", "/en/works/x/c-1");
    expect(inside).toBe("/en/account?welcome=1&next=%2Fen%2Fworks%2Fx%2Fc-1");
    expect(nextPathSchema.safeParse(inside).success).toBe(true);
    expect(carriedReturn(inside)).toBe("/en/works/x/c-1");
    expect(withReturn("/account/sign-in", undefined)).toBe("/account/sign-in");
    for (const other of [
      undefined,
      "/en/account?welcome=1",
      "/en/account/sign-in?next=%2Fen%2Fworks%2Fx",
      "/en/account?next=%2Fen%2Fworks%2Fx&next=%2Fen%2Fworks%2Fy",
      "/en/account?next=%2Fen%2Faccount",
    ]) {
      expect(carriedReturn(other), String(other)).toBeUndefined();
    }
  });

  it("is short enough to pass the outer rule with the longest addresses", () => {
    const slug = "x".repeat(120);
    const inside = withReturn(
      "/en/account?welcome=1",
      readingReturn(`/en/account/read/${slug}/${slug}`),
    );
    expect(nextPathSchema.safeParse(inside).success).toBe(true);
  });
});

describe("sign-up and sign-in input", () => {
  const signUp = {
    locale: "en",
    email: " Reader@Example.ORG ",
    password: "Placeholder12",
    displayName: "Placeholder reader",
    age: "confirmed",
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

describe("returnBeforeSwitch (OI-S9)", () => {
  const HOST = "site.example";
  const from = (path: string, host = HOST) => `https://${host}${path}`;
  const work = "/ne/account/sign-in?next=%2Fne%2Fworks%2Fplaceholder%2Fc-2";

  it("keeps the work or chapter, in the language switched to", () => {
    expect(returnBeforeSwitch(from(work), HOST, "en", "sign-in")).toBe("/en/works/placeholder/c-2");
    expect(
      returnBeforeSwitch(
        from("/en/account/sign-up?next=%2Fen%2Faccount%2Fread%2Fplaceholder"),
        HOST,
        "ne",
        "sign-up",
      ),
    ).toBe("/ne/account/read/placeholder");
  });

  it("trusts nothing but this very page in the other language, on this host", () => {
    for (const [referer, host] of [
      [null, HOST],
      [from(work), null],
      ["not an address", HOST],
      [from(work, "evil.example"), HOST],
      [from(work, `${HOST}.evil.example`), HOST],
      // The same language: not a switch.
      [from("/en/account/sign-in?next=%2Fen%2Fworks%2Fplaceholder"), HOST],
      // Another page of the site.
      [from("/ne/account/sign-up?next=%2Fne%2Fworks%2Fplaceholder"), HOST],
      [from("/ne/search?next=%2Fne%2Fworks%2Fplaceholder"), HOST],
      // Not a work or chapter, or not one address.
      [from("/ne/account/sign-in?next=%2Fadmin"), HOST],
      [from("/ne/account/sign-in?next=%2F%2Fevil.example%2Fne%2Fworks%2Fx"), HOST],
      [from("/ne/account/sign-in?next=https%3A%2F%2Fevil.example%2Fne%2Fworks%2Fx"), HOST],
      [from("/ne/account/sign-in?next=%2Fne%2Fworks%2Fx%3Fkey%3D1"), HOST],
      [from(`${work}&next=%2Fne%2Fworks%2Fother`), HOST],
      [from("/ne/account/sign-in"), HOST],
    ] as const) {
      expect(returnBeforeSwitch(referer, host, "en", "sign-in"), String(referer)).toBeUndefined();
    }
  });
});

describe("afterConfirm", () => {
  it("sends recovery links to the new-password form", () => {
    expect(afterConfirm("recovery", "en")).toBe("/en/account/new-password");
    expect(afterConfirm("signup", "ne")).toBe("/ne/account?welcome=1");
    // The reading page goes with it (P7-7 A), and nothing but a reading page does.
    expect(
      afterConfirm("recovery", "en", "/en/account/new-password?next=%2Fen%2Fworks%2Fplaceholder"),
    ).toBe("/en/account/new-password?next=%2Fen%2Fworks%2Fplaceholder");
    for (const next of ["%2Fadmin", "%2F%2Fevil.example", "%2Fen%2Fworks%2Fx%3Fk%3D1"]) {
      expect(afterConfirm("recovery", "en", `/en/account/new-password?next=${next}`), next).toBe(
        "/en/account/new-password",
      );
    }
  });

  it("opens the reading page a new reader came from, in the language they registered in", () => {
    const asked = (path: string, locale = "en") =>
      withReturn(`/${locale}/account?welcome=1`, readingReturn(path));
    // A public page is the same for everyone, so the address stays clean.
    expect(afterConfirm("signup", "en", asked("/en/works/placeholder"))).toBe(
      "/en/works/placeholder",
    );
    expect(afterConfirm("signup", "ne", asked("/en/works/placeholder/c-2", "ne"))).toBe(
      "/ne/works/placeholder/c-2",
    );
    // A protected work's private page says that the email is confirmed.
    expect(afterConfirm("signup", "ne", asked("/ne/account/read/placeholder/c-2", "ne"))).toBe(
      "/ne/account/read/placeholder/c-2?welcome=1",
    );
  });

  it("falls back to the account when the inner address is anything else", () => {
    for (const inner of [
      "https%3A%2F%2Fexample.org",
      "%2F%2Fexample.org%2Fen%2Fworks%2Fx",
      "%2Fen%2Fworks%2Fx%3Fkey%3Dsecret",
      "%2Fadmin",
      "%2Fen%2Faccount%2Fexport",
    ]) {
      const asked = `/en/account?welcome=1&next=${inner}`;
      expect(afterConfirm("signup", "en", asked)).toBe(asked);
    }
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
