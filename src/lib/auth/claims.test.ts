import { describe, expect, it } from "vitest";
import { checkAdmin, viewerFromClaims } from "./claims";

const sub = "11111111-1111-4111-8111-111111111111";

describe("viewerFromClaims", () => {
  it("reads a signed-in reader", () => {
    expect(viewerFromClaims({ sub, role: "authenticated", aal: "aal1" })).toEqual({
      userId: sub,
      aal: "aal1",
      isAdmin: false,
    });
  });

  it("recognises the admin claim from the access token hook", () => {
    expect(
      viewerFromClaims({ sub, role: "authenticated", aal: "aal2", user_role: "admin" }),
    ).toMatchObject({ isAdmin: true, aal: "aal2" });
  });

  it("treats anon tokens and malformed claims as signed out", () => {
    expect(viewerFromClaims({ role: "anon" })).toBeNull();
    expect(viewerFromClaims({ sub: "not-a-uuid", role: "authenticated" })).toBeNull();
    expect(viewerFromClaims(null)).toBeNull();
  });

  it("downgrades unknown assurance levels and roles", () => {
    expect(
      viewerFromClaims({ sub, role: "authenticated", aal: "aal9", user_role: "superuser" }),
    ).toEqual({ userId: sub, aal: "aal1", isAdmin: false });
  });
});

describe("checkAdmin", () => {
  const reader = { userId: sub, aal: "aal2" as const, isAdmin: false };
  const adminAal1 = { userId: sub, aal: "aal1" as const, isAdmin: true };
  const adminAal2 = { userId: sub, aal: "aal2" as const, isAdmin: true };

  it("requires sign-in, the admin role and MFA", () => {
    expect(checkAdmin(null)).toEqual({ ok: false, reason: "unauthenticated" });
    expect(checkAdmin(reader)).toEqual({ ok: false, reason: "forbidden" });
    expect(checkAdmin(adminAal1)).toEqual({ ok: false, reason: "mfa_required" });
    expect(checkAdmin(adminAal2)).toEqual({ ok: true, viewer: adminAal2 });
  });
});
