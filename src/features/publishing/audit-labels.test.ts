import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AUDIT_LABELS, auditLabel } from "./audit-labels";

const dir = join(process.cwd(), "supabase", "migrations");
const sql = readdirSync(dir)
  .filter((file) => file.endsWith(".sql"))
  .map((file) => readFileSync(join(dir, file), "utf8"))
  .join("\n");

describe("audit labels", () => {
  it("names every action the migrations write", () => {
    const actions = new Set<string>();
    for (const match of sql.matchAll(
      /'((?:work|section|collection|comment|manga|part|media)\.[a-z_]+)'/g,
    )) {
      actions.add(match[1]!);
    }
    expect(actions.size).toBeGreaterThan(10);
    for (const action of actions) expect(AUDIT_LABELS[action], action).toBeTruthy();
  });

  it("falls back to the code for an unknown action", () => {
    expect(auditLabel("something.new")).toBe("something.new");
  });
});
