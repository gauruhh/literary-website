import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Unit tests for the reader account actions (Phase 5 C1): administrators can never hold a
 * session started here or change their password through a reader's recovery link, sign-up
 * and reset answer the same whether or not an address has an account, the honeypot learns
 * nothing, and the return address after sign-in stays on this site. Supabase Auth itself is
 * exercised by e2e-auth/reader-account.spec.ts. Placeholder addresses only.
 */

vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
class Redirect extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
const setCookie = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ set: setCookie }) }));

type Viewer = { userId: string; aal: string; isAdmin: boolean } | null;
let viewer: Viewer = null;
vi.mock("@/lib/auth/claims", () => ({ viewerFromClaims: () => viewer }));

let settings: { preferred_locale: string; preferred_theme: string } | null = null;
let authError: { code?: string; message?: string; status?: number } | null = null;
const auth = {
  signUp: vi.fn(async () => ({ error: authError })),
  signInWithPassword: vi.fn(async () => ({
    data: { session: authError ? null : { access_token: "token" } },
    error: authError,
  })),
  getClaims: vi.fn(async () => ({ data: viewer ? { claims: {} } : null })),
  signOut: vi.fn(async () => ({ error: null })),
  resetPasswordForEmail: vi.fn(async () => ({ error: authError })),
  updateUser: vi.fn(async () => ({ error: authError })),
};
function from() {
  const builder = {
    select: () => builder,
    eq: () => builder,
    maybeSingle: async () => ({ data: settings }),
  };
  return builder;
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth, from }),
}));

const { requestPasswordReset, setNewPassword, signIn, signOut, signUp } = await import("./actions");

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const READER = { userId: "77777777-7777-4777-8777-777777777777", aal: "aal1", isAdmin: false };
const password = "Placeholder-Pass-123";
const signInForm = (extra: Record<string, string> = {}) =>
  form({ locale: "ne", email: "reader@example.com", password, ...extra });

beforeEach(() => {
  vi.clearAllMocks();
  viewer = null;
  settings = null;
  authError = null;
});

describe("signUp", () => {
  const signUpForm = (extra: Record<string, string> = {}) =>
    form({
      locale: "en",
      email: "new@example.com",
      password,
      displayName: "Placeholder Reader",
      ...extra,
    });

  it("a filled honeypot gets the normal answer and nothing is sent", async () => {
    expect(await signUp({}, signUpForm({ website: "x" }))).toEqual({
      ok: true,
      message: "checkEmail",
    });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("a weak password is explained before anything is sent", async () => {
    expect(await signUp({}, signUpForm({ password: "short" }))).toEqual({
      message: "passwordRule",
    });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("an address that already has an account gets the same answer as a new one", async () => {
    const fresh = await signUp({}, signUpForm());
    authError = { code: "user_already_exists", message: "User already registered", status: 422 };
    const existing = await signUp({}, signUpForm());
    expect(existing).toEqual(fresh);
    // Nothing the reader typed comes back from the server, for either address (AUTH-03).
    expect(fresh).toEqual({ ok: true, message: "checkEmail" });
  });

  const emailLeadsTo = () => {
    const [[sent]] = auth.signUp.mock.calls as unknown as [
      [{ options: { emailRedirectTo: string } }],
    ];
    const url = new URL(sent.options.emailRedirectTo);
    return `${url.pathname}${url.search}`;
  };

  it("carries the reading page inside the account address (AUTH-01)", async () => {
    await signUp({}, signUpForm({ next: "/en/account/read/placeholder/c-2" }));
    expect(emailLeadsTo()).toBe(
      "/en/account?welcome=1&next=%2Fen%2Faccount%2Fread%2Fplaceholder%2Fc-2",
    );
  });

  it("drops any other return address and still registers", async () => {
    for (const next of [
      "",
      "//evil.example",
      "https://evil.example/en/works/x",
      "/en/works/x?k=1",
    ]) {
      auth.signUp.mockClear();
      expect(await signUp({}, signUpForm({ next }))).toMatchObject({ ok: true });
      expect(emailLeadsTo(), next).toBe("/en/account?welcome=1");
    }
  });
});

describe("signIn", () => {
  it("an administrator's password is refused here and the session ended", async () => {
    viewer = { userId: "admin", aal: "aal1", isAdmin: true };
    expect(await signIn({}, signInForm())).toEqual({ message: "signInFailed" });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("a reader goes to the account in their saved language, with their theme handed over", async () => {
    viewer = READER;
    settings = { preferred_locale: "en", preferred_theme: "dark" };
    await expect(signIn({}, signInForm())).rejects.toThrow("/en/account");
    expect(setCookie).toHaveBeenCalledWith(
      expect.any(String),
      "dark",
      expect.objectContaining({ maxAge: 300, sameSite: "lax" }),
    );
  });

  it("returns to the page the reader came from, on this site only", async () => {
    viewer = READER;
    await expect(signIn({}, signInForm({ next: "/ne/works/placeholder" }))).rejects.toThrow(
      "/ne/works/placeholder",
    );
    for (const next of ["//evil.example/ne", "https://evil.example", "/ne/\\evil", "/xx/works"]) {
      expect(await signIn({}, signInForm({ next }))).toEqual({ message: "invalidInput" });
    }
  });

  it("a wrong password never says why", async () => {
    authError = { code: "invalid_credentials", message: "Invalid login credentials", status: 400 };
    const state = await signIn({}, signInForm());
    expect(state.message).toBeDefined();
    expect(JSON.stringify(state)).not.toContain("Invalid login credentials");
  });
});

describe("requestPasswordReset", () => {
  it("answers the same whether or not the address has an account", async () => {
    const known = await requestPasswordReset({}, form({ locale: "ne", email: "a@example.com" }));
    authError = { code: "user_not_found", message: "User not found", status: 404 };
    const unknown = await requestPasswordReset({}, form({ locale: "ne", email: "b@example.com" }));
    expect(unknown).toEqual(known);
  });

  it("a filled honeypot sends nothing", async () => {
    expect(
      await requestPasswordReset({}, form({ locale: "ne", email: "a@example.com", website: "x" })),
    ).toEqual({ ok: true, message: "resetSent" });
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("setNewPassword", () => {
  const newPasswordForm = (confirm = password) => form({ locale: "en", password, confirm });

  it("the two passwords must match", async () => {
    expect(await setNewPassword({}, newPasswordForm("Different-Pass-123"))).toEqual({
      message: "passwordsDiffer",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("never changes an administrator's password, nor works without a session", async () => {
    viewer = { userId: "admin", aal: "aal2", isAdmin: true };
    await expect(setNewPassword({}, newPasswordForm())).rejects.toThrow("/en/account/sign-in");
    viewer = null;
    await expect(setNewPassword({}, newPasswordForm())).rejects.toThrow("/en/account/sign-in");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("changes a reader's password", async () => {
    viewer = READER;
    await expect(setNewPassword({}, newPasswordForm())).rejects.toThrow(
      "/en/account?password=changed",
    );
    expect(auth.updateUser).toHaveBeenCalledWith({ password });
  });
});

describe("signOut", () => {
  it("ends the local session and goes home in the page's language (Nepali by default)", async () => {
    await expect(signOut(form({ locale: "en" }))).rejects.toThrow("/en");
    await expect(signOut(form({ locale: "fr" }))).rejects.toThrow("/ne");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
