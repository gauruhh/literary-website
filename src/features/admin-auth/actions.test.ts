import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_HOME, ADMIN_LOGIN, ADMIN_MFA } from "@/lib/auth/admin-gate";
import { authMessages } from "./schema";

/*
 * Unit tests for the administrator sign-in and TOTP actions (Phase 3 M1, rule 4): a session
 * that is not an administrator's is ended at once with the same message as a wrong password,
 * an aal1 administrator goes to the MFA step, a second authenticator can never be added
 * through the site, and signing out deletes the local-recovery key first. Supabase Auth
 * itself is exercised by e2e-auth (sign-in, TOTP, claims). No real credentials.
 */

vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
class Redirect extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));

type Viewer = { userId: string; aal: "aal1" | "aal2"; isAdmin: boolean } | null;
let viewer: Viewer = null;
vi.mock("@/lib/auth/claims", () => ({ viewerFromClaims: () => viewer }));

const auth = {
  signInWithPassword: vi.fn(async () => ({
    data: { session: { access_token: "token" } } as { session: unknown },
    error: null as unknown,
  })),
  getClaims: vi.fn(async () => ({ data: viewer ? { claims: { sub: viewer.userId } } : null })),
  signOut: vi.fn<(options: { scope: string }) => Promise<{ error: null }>>(async () => ({
    error: null,
  })),
  getUser: vi.fn(async () => ({
    data: { user: { factors: [] as { id: string; status: string }[] } },
    error: null,
  })),
  mfa: {
    unenroll: vi.fn<(input: { factorId: string }) => Promise<{ error: null }>>(async () => ({
      error: null,
    })),
    enroll: vi.fn(async () => ({
      data: { id: "factor-new", totp: { qr_code: "qr", secret: "placeholder" } },
      error: null,
    })),
    challengeAndVerify: vi.fn<
      (input: { factorId: string; code: string }) => Promise<{ error: unknown }>
    >(async () => ({ error: null })),
  },
};
const deletes: unknown[][] = [];
function from(table: string) {
  const builder = {
    delete: () => builder,
    eq: (column: string, value: unknown) => {
      deletes.push([table, column, value]);
      return Promise.resolve({ error: null });
    },
  };
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth, from }),
}));

const { signIn, signOut, startTotpEnrollment, verifyTotp } = await import("./actions");

const ADMIN = "55555555-5555-4555-8555-555555555555";
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const credentials = form({ email: "placeholder@example.com", password: "Placeholder-pass-1" });

beforeEach(() => {
  vi.clearAllMocks();
  deletes.length = 0;
  viewer = null;
});

describe("signIn", () => {
  it("refuses malformed input without asking Supabase", async () => {
    expect(await signIn({}, form({ email: "not-an-email", password: "" }))).toEqual({
      error: authMessages.invalidInput,
    });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("a reader's correct password: the session is ended, with the wrong-password message", async () => {
    viewer = { userId: "reader", aal: "aal1", isAdmin: false };
    expect(await signIn({}, credentials)).toEqual({ error: authMessages.signInFailed });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("an administrator without MFA yet goes to the MFA step", async () => {
    viewer = { userId: ADMIN, aal: "aal1", isAdmin: true };
    await expect(signIn({}, credentials)).rejects.toThrow(ADMIN_MFA);
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("an aal2 administrator goes to the dashboard", async () => {
    viewer = { userId: ADMIN, aal: "aal2", isAdmin: true };
    await expect(signIn({}, credentials)).rejects.toThrow(ADMIN_HOME);
  });

  it("a failed sign-in never says why", async () => {
    auth.signInWithPassword.mockResolvedValueOnce({
      data: { session: null },
      error: { code: "invalid_credentials", message: "Invalid login credentials" },
    });
    const state = await signIn({}, credentials);
    expect(Object.values(authMessages)).toContain(state.error);
  });
});

describe("startTotpEnrollment", () => {
  it("needs an administrator session", async () => {
    viewer = { userId: "reader", aal: "aal1", isAdmin: false };
    await expect(startTotpEnrollment()).rejects.toThrow(ADMIN_LOGIN);
    expect(auth.mfa.enroll).not.toHaveBeenCalled();
  });

  it("never adds a second authenticator once one is verified", async () => {
    viewer = { userId: ADMIN, aal: "aal1", isAdmin: true };
    auth.getUser.mockResolvedValueOnce({
      data: { user: { factors: [{ id: "factor-1", status: "verified" }] } },
      error: null,
    });
    expect(await startTotpEnrollment()).toEqual({ error: authMessages.alreadyEnrolled });
    expect(auth.mfa.enroll).not.toHaveBeenCalled();
    expect(auth.mfa.unenroll).not.toHaveBeenCalled();
  });

  it("removes abandoned unverified factors, then enrols", async () => {
    viewer = { userId: ADMIN, aal: "aal1", isAdmin: true };
    auth.getUser.mockResolvedValueOnce({
      data: { user: { factors: [{ id: "factor-old", status: "unverified" }] } },
      error: null,
    });
    const state = await startTotpEnrollment();
    expect(auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: "factor-old" });
    expect(state.enrollment?.factorId).toBe("factor-new");
  });
});

describe("verifyTotp", () => {
  const factorId = "66666666-6666-4666-8666-666666666666";

  it("refuses a malformed code without asking Supabase", async () => {
    viewer = { userId: ADMIN, aal: "aal1", isAdmin: true };
    expect(await verifyTotp({}, form({ factorId, code: "12ab" }))).toEqual({
      error: authMessages.invalidCode,
    });
    expect(auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });

  it("needs an administrator session", async () => {
    viewer = null;
    await expect(verifyTotp({}, form({ factorId, code: "123456" }))).rejects.toThrow(ADMIN_LOGIN);
    expect(auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });

  it("a rejected code stays on the form; an accepted one goes to the dashboard", async () => {
    viewer = { userId: ADMIN, aal: "aal1", isAdmin: true };
    auth.mfa.challengeAndVerify.mockResolvedValueOnce({
      error: { code: "mfa_verification_failed" },
    });
    const state = await verifyTotp({}, form({ factorId, code: "123456" }));
    expect(Object.values(authMessages)).toContain(state.error);
    await expect(verifyTotp({}, form({ factorId, code: "123456" }))).rejects.toThrow(ADMIN_HOME);
  });
});

describe("signOut", () => {
  it("deletes this administrator's recovery key, then ends the local session", async () => {
    viewer = { userId: ADMIN, aal: "aal2", isAdmin: true };
    await expect(signOut()).rejects.toThrow(ADMIN_LOGIN);
    expect(deletes).toEqual([["editor_recovery_keys", "user_id", ADMIN]]);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("without a session, deletes nothing and still goes to sign-in", async () => {
    viewer = null;
    await expect(signOut()).rejects.toThrow(ADMIN_LOGIN);
    expect(deletes).toEqual([]);
  });
});
