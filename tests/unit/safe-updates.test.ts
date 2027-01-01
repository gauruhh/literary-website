import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/*
 * Supabase loads `safeupdate` for everything that comes through its API: an UPDATE or DELETE without a WHERE is
 * refused there, also inside a function. psql, pgTAP and the SQL editor do not load it, so only a request of the
 * website shows it. That is how the list of deletions never left the database (sixth push, 2027-01-01).
 */
const FOLDER = "supabase/migrations";

/** Run by the owner or a script in psql, never through the API. */
const BY_HAND = [
  "private.number_anew",
  "private.recovery_close",
  "private.recovery_files_lost",
  "private.recovery_open",
  "private.recovery_reapply",
  "private.set_server_key",
];

/** Every function as the last migration left it. */
function functions() {
  const last = new Map<string, string>();
  for (const file of readdirSync(FOLDER).sort()) {
    const sql = readFileSync(`${FOLDER}/${file}`, "utf8");
    for (const found of sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+([\w.]+)\s*\(/gi)) {
      const from = found.index + found[0].length;
      const quote = /\bas\s+(\$\w*\$)/i.exec(sql.slice(from));
      if (!quote) throw new Error(`${file}: ${found[1]} has no body`);
      const start = from + quote.index + quote[0].length;
      last.set(found[1]!, sql.slice(start, sql.indexOf(quote[1]!, start)));
    }
  }
  return last;
}

/** Its changes that have no WHERE of their own; one inside brackets belongs to something else. */
function unconditional(body: string) {
  const plain = body.replace(/--[^\n]*/g, "").replace(/'(?:[^']|'')*'/g, "''");
  const change =
    /\bupdate\s+[\w.]+(?:\s+(?:as\s+)?(?!set\b)\w+)?\s+set\b|\bdelete\s+from\s+[\w.]+/gi;
  return [...plain.matchAll(change)].filter((found) => {
    let depth = 0;
    let own = "";
    for (const letter of plain.slice(found.index + found[0].length)) {
      if (letter === "(") depth++;
      if (letter === ")") depth--;
      if (depth < 0 || (letter === ";" && depth === 0)) break;
      if (depth === 0) own += letter;
    }
    return !/\bwhere\b/i.test(own);
  });
}

describe("changes without a condition", () => {
  it("are seen by this test", () => {
    expect(unconditional("update private.a set b = 1;")).toHaveLength(1);
    expect(unconditional("delete from private.a x;")).toHaveLength(1);
    expect(unconditional("update private.a x set b = (select 1 where true);")).toHaveLength(1);
    expect(
      unconditional("with y as (delete from a returning *) select 1 where true;"),
    ).toHaveLength(1);
    expect(unconditional("update private.a set b = 1 where id; -- update a set b = 1")).toEqual([]);
  });

  it("stand in no function the website can reach", () => {
    const all = functions();
    expect(all.size).toBeGreaterThan(300);
    const found = [...all].filter(([, body]) => unconditional(body).length > 0);
    expect(found.map(([name]) => name).sort()).toEqual(BY_HAND);
  });
});
