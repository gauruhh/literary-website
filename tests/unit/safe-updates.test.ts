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

/** Migration 32 drops it and writes it anew; 29 to 33 are applied in one go, before the website calls it. */
const GONE_IN_32 = ["20261230160000_final_corrections.sql private.recovery_copied"];

/**
 * Every function as the last migration left it, or only those one migration writes: a later one hides an earlier
 * definition, and between the two that one is in force (sixth independent review).
 */
function functions(only = /./) {
  const last = new Map<string, string>();
  for (const file of readdirSync(FOLDER).sort()) {
    if (!only.test(file)) continue;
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

  it("nor in any migration that is not applied yet, also where a later one writes the function again", () => {
    for (const file of readdirSync(FOLDER).filter((one) => one > "202612140")) {
      const all = functions(new RegExp(file));
      for (const [name, body] of all)
        if (!BY_HAND.includes(name) && !GONE_IN_32.includes(`${file} ${name}`))
          expect(unconditional(body), `${file} ${name}`).toEqual([]);
    }
  });

  // A text that is run as a statement is not looked into above, because it stands between quotes.
  it("nor hidden in a statement that is put together as a text", () => {
    const texts = (body: string) =>
      [...body.matchAll(/\bexecute\s+(?:format\s*\(\s*)?'((?:[^']|'')*)'/gi)]
        .map(([, text]) => text!)
        .filter((text) => /^\s*(?:update|delete)\b/i.test(text) && !/\bwhere\b/i.test(text));
    expect(
      texts("execute 'delete from a'; execute format('update %I set b = 1', x);"),
    ).toHaveLength(2);
    expect(texts("execute format('delete from %s where %s', x, y);")).toEqual([]);
    const found = [...functions()].filter(([, body]) => texts(body).length > 0);
    expect(found.map(([name]) => name)).toEqual(["private.recovery_reapply"]);
  });
});

// The database tests see 33's version only. Sixth independent review, R1: both ask which database a receipt is for.
it("migrations 32 and 33 take a receipt for a list under the same conditions", () => {
  const body = (file: string) => {
    const text = readFileSync(`${FOLDER}/${file}`, "utf8");
    const from = text.indexOf("function private.recovery_copied(p_database");
    return text.slice(from, text.indexOf("$$;", from)).replace(", copy_checked_at = now()", "");
  };
  const first = body("20261230170000_review_corrections.sql");
  expect(first).toContain("s.histories[cardinality(s.histories)] = p_database");
  expect(body("20261231120000_recovery_notes.sql")).toBe(first);
});
