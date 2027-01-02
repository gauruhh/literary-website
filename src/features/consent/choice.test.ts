import { describe, expect, it } from "vitest";
import { CHOICE_COOKIE, readChoice } from "./choice";

describe("the cookie choice", () => {
  it("is what the reader chose", () => {
    expect(readChoice("cookie-choice=all")).toBe("all");
    expect(readChoice("theme-sync=dark; cookie-choice=essential; sb-x=1")).toBe("essential");
    expect(readChoice(`a=1;${CHOICE_COOKIE}=all;b=2`)).toBe("all");
  });
  it.each([null, "", "cookie-choice=", "cookie-choice=yes", "cookie-choice=allx"])(
    "is nothing for %j, which is never an agreement",
    (cookies) => expect(readChoice(cookies)).toBeNull(),
  );
  it("cannot be hidden in another cookie's name", () => {
    expect(readChoice("not-cookie-choice=all")).toBeNull();
    expect(readChoice("x=cookie-choice=all")).toBeNull();
  });
});
