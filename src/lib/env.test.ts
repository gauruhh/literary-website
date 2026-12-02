import { describe, expect, it } from "vitest";
import { EnvError, assertEnvAtBuild, parsePublicEnv } from "./env";

const fakeJwt = (role: string) =>
  ["e30", Buffer.from(JSON.stringify({ role })).toString("base64url"), "sig"].join(".");

const valid = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_placeholder-for-tests",
};

describe("parsePublicEnv", () => {
  it("accepts a publishable key and URL", () => {
    expect(parsePublicEnv(valid).NEXT_PUBLIC_SUPABASE_URL).toBe("http://127.0.0.1:54321");
  });

  it("accepts the legacy anon JWT", () => {
    expect(() =>
      parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: fakeJwt("anon") }),
    ).not.toThrow();
  });

  it("reports every missing variable", () => {
    expect(() => parsePublicEnv({})).toThrow(/NEXT_PUBLIC_SUPABASE_URL[\s\S]*PUBLISHABLE_KEY/);
  });

  it("rejects a non-URL", () => {
    expect(() => parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_URL: "not a url" })).toThrow(
      EnvError,
    );
  });

  it("refuses secret keys in public variables (ST-15)", () => {
    expect(() =>
      parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_abc123" }),
    ).toThrow(/SECRET key/);
    expect(() =>
      parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: fakeJwt("service_role") }),
    ).toThrow(/service-role/);
  });

  it("rejects unknown key formats", () => {
    expect(() =>
      parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "something-else" }),
    ).toThrow(/publishable key/);
  });
});

describe("assertEnvAtBuild", () => {
  it("fails production builds when configuration is missing", () => {
    expect(() => assertEnvAtBuild({}, "production")).toThrow(EnvError);
  });

  it("only warns in development", () => {
    const warn = console.warn;
    console.warn = () => {};
    try {
      expect(() => assertEnvAtBuild({}, "development")).not.toThrow();
    } finally {
      console.warn = warn;
    }
  });
});
