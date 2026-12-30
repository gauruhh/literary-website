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
