import { describe, expect, it } from "vitest";
import { adminGate, isAdminPath } from "./admin-gate";
import type { Viewer } from "./claims";

const userId = "11111111-1111-4111-8111-111111111111";
const reader: Viewer = { userId, aal: "aal1", isAdmin: false };
const readerAal2: Viewer = { userId, aal: "aal2", isAdmin: false };
const adminAal1: Viewer = { userId, aal: "aal1", isAdmin: true };
const adminAal2: Viewer = { userId, aal: "aal2", isAdmin: true };

const to = (path: string) => ({ action: "redirect", to: path });
const allow = { action: "allow" };

describe("isAdminPath", () => {
  it("matches the admin area only", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/login")).toBe(true);
    expect(isAdminPath("/admin/works/1")).toBe(true);
    expect(isAdminPath("/administrator")).toBe(false);
    expect(isAdminPath("/ne/admin")).toBe(false);
    expect(isAdminPath("/")).toBe(false);
  });
});

describe("adminGate (ST-08)", () => {
  it("sends signed-out visitors to sign-in from every admin page", () => {
    expect(adminGate("/admin", null)).toEqual(to("/admin/login"));
    expect(adminGate("/admin/mfa", null)).toEqual(to("/admin/login"));
    expect(adminGate("/admin/works/new", null)).toEqual(to("/admin/login"));
    expect(adminGate("/admin/login", null)).toEqual(allow);
  });

  it("never lets a reader past sign-in, whatever their assurance level", () => {
    for (const viewer of [reader, readerAal2]) {
      expect(adminGate("/admin", viewer)).toEqual(to("/admin/login"));
      expect(adminGate("/admin/mfa", viewer)).toEqual(to("/admin/login"));
      expect(adminGate("/admin/login", viewer)).toEqual(allow);
    }
  });

  it("holds an admin without MFA (aal1) at the MFA step", () => {
    expect(adminGate("/admin", adminAal1)).toEqual(to("/admin/mfa"));
    expect(adminGate("/admin/works", adminAal1)).toEqual(to("/admin/mfa"));
    expect(adminGate("/admin/login", adminAal1)).toEqual(allow);
    expect(adminGate("/admin/mfa", adminAal1)).toEqual(allow);
  });

  it("lets an aal2 admin in and skips the MFA step", () => {
    expect(adminGate("/admin", adminAal2)).toEqual(allow);
    expect(adminGate("/admin/works/new", adminAal2)).toEqual(allow);
    expect(adminGate("/admin/mfa", adminAal2)).toEqual(to("/admin"));
  });

  it("always lets the sign-in page decide for itself (no redirect loop after revocation)", () => {
    for (const viewer of [null, reader, readerAal2, adminAal1, adminAal2]) {
      expect(adminGate("/admin/login", viewer)).toEqual(allow);
    }
  });

  it("is not fooled by trailing slashes", () => {
    expect(adminGate("/admin/mfa/", adminAal2)).toEqual(to("/admin"));
    expect(adminGate("/admin/", null)).toEqual(to("/admin/login"));
    expect(adminGate("/admin/login/", null)).toEqual(allow);
  });
});
