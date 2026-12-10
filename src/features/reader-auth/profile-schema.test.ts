import { describe, expect, it } from "vitest";
import {
  avatarObjectPaths,
  deleteAccountFormSchema,
  preferencesFormSchema,
  profileFormSchema,
} from "./profile-schema";

describe("profile and data-rights inputs (Phase 5 C2)", () => {
  it("normalises a display name and refuses unsafe characters", () => {
    expect(
      profileFormSchema.parse({ locale: "ne", displayName: "  Placeholder Reader  " }).displayName,
    ).toBe("Placeholder Reader");
    expect(profileFormSchema.safeParse({ locale: "ne", displayName: "a‮b" }).success).toBe(false);
    expect(profileFormSchema.safeParse({ locale: "ne", displayName: "   " }).success).toBe(false);
  });

  it("accepts only the known languages and themes", () => {
    const ok = { locale: "en", preferredLocale: "ne", preferredTheme: "dark" };
    expect(preferencesFormSchema.safeParse(ok).success).toBe(true);
    expect(preferencesFormSchema.safeParse({ ...ok, preferredLocale: "fr" }).success).toBe(false);
    expect(preferencesFormSchema.safeParse({ ...ok, preferredTheme: "sepia" }).success).toBe(false);
  });

  it("deletes only with a password and the explicit confirmation", () => {
    const ok = { locale: "en", password: "x", confirm: "delete" };
    expect(deleteAccountFormSchema.safeParse(ok).success).toBe(true);
    expect(deleteAccountFormSchema.safeParse({ ...ok, confirm: undefined }).success).toBe(false);
    expect(deleteAccountFormSchema.safeParse({ ...ok, confirm: "on" }).success).toBe(false);
    expect(deleteAccountFormSchema.safeParse({ ...ok, password: "" }).success).toBe(false);
  });

  it("names only the caller's own avatar objects", () => {
    const id = "11111111-1111-1111-1111-111111111111";
    expect(avatarObjectPaths(id)).toEqual([
      `${id}/avatar.jpg`,
      `${id}/avatar.png`,
      `${id}/avatar.webp`,
    ]);
  });
});
