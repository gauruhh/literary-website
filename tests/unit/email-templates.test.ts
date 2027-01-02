import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The two account emails (branding, 2026-12-28): written by scripts/email-templates.mjs. */
const read = (name: string) => readFileSync(`supabase/templates/${name}.html`, "utf8");

describe.each([
  ["confirmation", "signup"],
  ["recovery", "recovery"],
])("the %s email", (name, type) => {
  const html = read(name);
  // The one-time token, the site's own address and the checked return address (Phase 5 C1).
  const link = `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=${type}&next={{ .RedirectTo | urlquery }}`;

  it("links only to the site's confirmation address, from the button and in plain text", () => {
    const links = [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1]);
    expect(links).toEqual([link, link]);
    expect(html).toContain(`>${link}</a>`);
  });

  it("uses only the provider's own values, and balanced conditions", () => {
    const actions = [...html.matchAll(/\{\{ (.*?) \}\}/g)].map((match) => match[1]!);
    const count = (wanted: string) => actions.filter((action) => action === wanted).length;
    const start = "if eq (printf `%v` .Data.locale) `en`";
    expect(count(start)).toBeGreaterThan(0);
    expect([count("else"), count("end")]).toEqual([count(start), count(start)]);
    expect(new Set(actions)).toEqual(
      new Set([start, "else", "end", ".SiteURL", ".TokenHash", ".RedirectTo | urlquery"]),
    );
  });

  it("speaks both languages and needs no picture, style sheet or script", () => {
    expect(html).toContain("Gauruh");
    expect(html).toMatch(/[ऀ-ॿ]/);
    expect(html).toMatch(/<img [^>]*width="48" height="48" alt=""/);
    expect(html).not.toMatch(/<(script|link|style)\b/);
    expect(html).toMatch(/© \d{4} Gaurab Subedi/);
  });
});

it("are what the script writes", () => {
  execFileSync(process.execPath, ["scripts/email-templates.mjs", "--check"]);
});
