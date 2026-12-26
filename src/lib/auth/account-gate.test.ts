import { describe, expect, it } from "vitest";
import { accountGate } from "./account-gate";
import type { Viewer } from "./claims";

const reader: Viewer = { userId: "r", isAdmin: false, aal: "aal1" };
const admin: Viewer = { userId: "a", isAdmin: true, aal: "aal2" };
const gate = (address: string, viewer: Viewer | null) =>
  accountGate(new URL(address, "http://site.test"), viewer);

describe("accountGate", () => {
  it("sends signed-out visitors of every private page to sign in", () => {
    for (const page of [
      "",
      "/",
      "/profile",
      "/preferences",
      "/privacy",
      "/protected-works",
      "/security",
    ]) {
      expect(gate(`/ne/account${page}`, null), page).toBe("/ne/account/sign-in");
    }
  });

  it("keeps the protected work or chapter for afterwards", () => {
    expect(gate("/en/account/read/a-work", null)).toBe(
      "/en/account/sign-in?next=%2Fen%2Faccount%2Fread%2Fa-work",
    );
    expect(gate("/en/account/read/a-work/c-2?welcome=1", null)).toBe(
      "/en/account/sign-in?next=%2Fen%2Faccount%2Fread%2Fa-work%2Fc-2",
    );
  });

  it("leaves everything else to the page", () => {
    for (const page of ["sign-in", "sign-up", "forgot-password", "new-password", "export", "x"]) {
      expect(gate(`/en/account/${page}`, null), page).toBeNull();
    }
    expect(gate("/en/account/read/Not%20a%20slug", null)).toBeNull();
    expect(gate("/en/accounts", null)).toBeNull();
    for (const page of ["", "/privacy", "/read/a-work", "/new-password"]) {
      expect(gate(`/en/account${page}`, reader), page).toBeNull();
    }
  });

  it("takes a signed-in reader past the sign-in pages, to a reading page only", () => {
    expect(gate("/en/account/sign-in", reader)).toBe("/en/account");
    expect(gate("/ne/account/sign-up?next=%2Fne%2Fworks%2Fa-work", reader)).toBe(
      "/ne/works/a-work",
    );
    for (const next of ["https://evil.example/en/works/x", "//evil.example", "/admin", "/en/x"]) {
      const address = `/en/account/sign-in?next=${encodeURIComponent(next)}`;
      expect(gate(address, reader), next).toBe("/en/account");
    }
    expect(gate("/en/account/sign-in?next=/en/works/a&next=/en/works/b", reader)).toBe(
      "/en/account",
    );
  });

  it("never sends an administrator anywhere", () => {
    for (const page of ["", "/sign-in", "/read/a-work"]) {
      expect(gate(`/en/account${page}`, admin), page).toBeNull();
    }
  });
});
