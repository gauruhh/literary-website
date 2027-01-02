import { describe, expect, it } from "vitest";
import { POST } from "./route";

const send = (choice: string | null, headers: Record<string, string> = {}) =>
  POST(
    new Request("https://example.test/api/cookie-choice", {
      method: "POST",
      headers: { host: "example.test", origin: "https://example.test", ...headers },
      body: new URLSearchParams(choice === null ? {} : { choice }),
    }),
  );

describe("keeping the cookie choice", () => {
  it.each(["all", "essential"])("keeps %s for 12 months", async (choice) => {
    const answer = await send(choice);
    expect(answer.status).toBe(204);
    const cookie = answer.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`cookie-choice=${choice}`);
    expect(cookie).toContain("Max-Age=31536000");
    expect(cookie).toMatch(/samesite=lax/i);
    // The page's own script has to be able to read it.
    expect(cookie).not.toMatch(/httponly/i);
    expect(answer.headers.get("cache-control")).toBe("no-store");
  });

  it("goes back to the page when the form was sent without the script", async () => {
    const html = { accept: "text/html,*/*" };
    const page = await send("essential", { ...html, referer: "https://example.test/en/about?a=1" });
    expect([page.status, page.headers.get("location")]).toEqual([303, "/en/about?a=1"]);
    const other = await send("essential", { ...html, referer: "https://attacker.example/x" });
    expect(other.headers.get("location")).toBe("/");
    // This site's own address, written so that it would read as another site's.
    for (const path of ["//attacker.example", "/\\attacker.example", "///attacker.example/"]) {
      const answer = await send("all", { ...html, referer: `https://example.test${path}` });
      expect(answer.headers.get("location")).toMatch(/^\/attacker\.example/);
    }
  });

  it.each<[string, Record<string, string>]>([
    ["another site", { origin: "https://attacker.example" }],
    ["an opaque origin", { origin: "null" }],
    ["no origin", { origin: "" }],
  ])("refuses %s, so nobody else can agree for the reader", async (_, headers) => {
    const answer = await send("all", headers);
    expect(answer.status).toBe(403);
    expect(answer.headers.get("set-cookie")).toBeNull();
  });

  it.each(["", "yes", "ALL", null])("refuses the unknown choice %j", async (choice) => {
    const answer = await send(choice);
    expect(answer.status).toBe(400);
    expect(answer.headers.get("set-cookie")).toBeNull();
  });
});
