import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

/**
 * The design review runs the signed-in suite again, so it needs the same made-up settings. On
 * 2026-12-30 five of its tests failed only because the newer ones were missing there.
 */
const read = (name: string) => readFileSync(`.github/workflows/${name}.yml`, "utf8");
const settings = (text: string) =>
  [
    ...text.matchAll(
      /^ {6}((?:CONTACT|SOCIAL|SITE_SERVER|JOBS|E2E_PORT|NEXT_PUBLIC)\w*: .+)$|^ +(echo "ANALYTICS_\w+=.+|psql .+set_server_key.+)$/gm,
    ),
  ].map((found) => found[1] ?? found[2]);

test("the design review has the settings of the signed-in tests", () => {
  const needed = settings(read("admin-auth"));
  expect(needed.length).toBeGreaterThanOrEqual(16);
  expect(settings(read("design-review"))).toEqual(needed);
});

test("so has the investigation with the ordinary Firefox", () => {
  expect(settings(read("released-firefox"))).toEqual(settings(read("admin-auth")));
});

/** Second independent review, 2026-12-30: the new check stands beside the others, not in their place. */
test("no Firefox check was taken away or softened for it", () => {
  const auth = readFileSync("playwright.auth.config.ts", "utf8");
  expect(auth).toMatch(/testMatch: \[READER_JOURNEYS, FIREFOX_DIAGNOSTICS\]/);
  expect(auth).toMatch(/retries: 0/);
  expect(read("admin-auth")).toMatch(/--project firefox /);
  expect(readFileSync("playwright.config.ts", "utf8")).toMatch(/name: "desktop-firefox"/);
  for (const file of ["e2e-auth/firefox-diagnostics.spec.ts", "e2e-firefox/journeys.spec.ts"]) {
    expect(readFileSync(file, "utf8")).not.toMatch(/\.(skip|fixme|fail)\(/);
  }
  expect(readFileSync("playwright.released-firefox.config.ts", "utf8")).toMatch(/retries: 0/);
  expect(read("released-firefox")).not.toMatch(/continue-on-error/);
});
