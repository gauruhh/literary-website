import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for the server-side administrator guard (rule 4; Phase 3 AC "access-token
 * claims"): the verified token must carry the admin claim at aal2 AND the database must still
 * hold the role, so a revoked role fails on the very next request while the old token is still
 * valid. Fails closed on every error. The end-to-end behaviour against Supabase is tested by
 * e2e-auth (sign-in, TOTP, claims, role revocation).
 */

vi.mock("server-only", () => ({}));
class Redirect extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));

const USER = "55555555-5555-4555-8555-555555555555";
let claims: Record<string, unknown> | null = null;
let claimsError: Error | null = null;
let roleRow: Record<string, unknown> | null = null;
let roleError: { code: string } | null = null;
const eq = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null, error: claimsError }) },
    from: (table: string) => {
      const builder = {
        select: () => builder,
        eq: (column: string, value: unknown) => {
          eq(table, column, value);
          return builder;
        },
        maybeSingle: async () => ({ data: roleRow, error: roleError }),
      };
      return builder;
    },
  }),
}));

const { AuthorizationError, checkAdminSession, getViewer, requireAdmin, requireAdminPage } =
  await import("./session");

const adminClaims = (aal = "aal2") => ({
  sub: USER,
  role: "authenticated",
  aal,
  user_role: "admin",
});

beforeEach(() => {
  vi.clearAllMocks();
  claims = null;
  claimsError = null;
  roleRow = { role: "admin" };
  roleError = null;
});

describe("getViewer", () => {
  it("is null without verified claims, or when verification fails", async () => {
    expect(await getViewer()).toBeNull();
    claims = adminClaims();
    claimsError = new Error("invalid JWT");
    expect(await getViewer()).toBeNull();
  });

  it("reads the viewer from verified claims", async () => {
    claims = adminClaims("aal1");
    expect(await getViewer()).toEqual({ userId: USER, aal: "aal1", isAdmin: true });
  });
});

describe("checkAdminSession", () => {
  it("an aal2 administrator whose role is still in the database passes", async () => {
    claims = adminClaims();
    expect(await checkAdminSession()).toMatchObject({ ok: true });
    expect(eq).toHaveBeenCalledWith("user_roles", "user_id", USER);
  });

  it("a revoked role fails at once, although the token still carries the claim", async () => {
    claims = adminClaims();
    roleRow = null;
    expect(await checkAdminSession()).toEqual({ ok: false, reason: "forbidden" });
  });

  it("fails closed when the role cannot be read", async () => {
    claims = adminClaims();
    roleError = { code: "XX000" };
    expect(await checkAdminSession()).toEqual({ ok: false, reason: "forbidden" });
  });

  it("aal1 needs MFA, and the database is not asked", async () => {
    claims = adminClaims("aal1");
    expect(await checkAdminSession()).toEqual({ ok: false, reason: "mfa_required" });
    expect(eq).not.toHaveBeenCalled();
  });

  it("a reader is forbidden and a visitor unauthenticated", async () => {
    claims = { sub: USER, role: "authenticated", aal: "aal2" };
    expect(await checkAdminSession()).toEqual({ ok: false, reason: "forbidden" });
    claims = null;
    expect(await checkAdminSession()).toEqual({ ok: false, reason: "unauthenticated" });
  });

  it("an anon token is never an administrator, whatever it claims", async () => {
    claims = { ...adminClaims(), role: "anon" };
    expect(await checkAdminSession()).toEqual({ ok: false, reason: "unauthenticated" });
  });
});

describe("requireAdmin and requireAdminPage", () => {
  it("requireAdmin throws a typed reason", async () => {
    claims = adminClaims("aal1");
    const error = await requireAdmin().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as InstanceType<typeof AuthorizationError>).reason).toBe("mfa_required");
    claims = adminClaims();
    expect(await requireAdmin()).toMatchObject({ userId: USER });
  });

  it("requireAdminPage sends people to the right step", async () => {
    claims = adminClaims("aal1");
    await expect(requireAdminPage()).rejects.toThrow("/admin/mfa");
    claims = null;
    await expect(requireAdminPage()).rejects.toThrow("/admin/login");
    claims = adminClaims();
    roleRow = null;
    await expect(requireAdminPage()).rejects.toThrow("/admin/login");
  });
});
