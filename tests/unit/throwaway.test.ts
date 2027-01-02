import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { expect, test } from "vitest";

/**
 * Fourth independent review, 1 January 2027, finding 1: a database that could not be looked at was
 * marked as a throwaway one. Here psql is a stand-in that fails or says nothing; what a real database
 * answers is in scripts/db/race-checks-test.sh.
 */
const run = (script: string, args: string[], psql: string) => {
  const dir = mkdtempSync(join(tmpdir(), "gauruh-psql-"));
  const asked = join(dir, "asked.txt");
  // Both are read: what comes on standard input and what stands in the command.
  writeFileSync(
    join(dir, "psql"),
    `#!/usr/bin/env bash\nask="$*"; [[ "$*" == *" -c "* ]] || ask="$ask $(cat)"\nprintf '%s\\n' "$ask" >> "${asked.replaceAll("\\", "/")}"\n${psql}\n`,
  );
  chmodSync(join(dir, "psql"), 0o755);
  const url = "postgresql://nobody:nothing@localhost:1/nowhere";
  const { status, stdout } = spawnSync("bash", [`scripts/db/${script}`, ...args, url], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${dir}${delimiter}${process.env["PATH"]}` },
  });
  return { status, said: stdout, asked: existsSync(asked) ? readFileSync(asked, "utf8") : "" };
};

test("no mark without an answer", { timeout: 60_000 }, () => {
  for (const [psql, why] of [
    ["exit 1", "the database cannot be looked at"],
    ['case "$ask" in *pg_class*) exit 3;; esac; echo t', "looking stops halfway"],
    ["exit 0", "it says nothing"],
    ["echo f", "it says that there is no mark"],
  ] as const) {
    const { status, said, asked } = run("throwaway.sh", ["mark"], psql);
    expect(status, why).toBe(1);
    expect(said, why).toContain("::error::Refused");
    // The mark is only ever asked for together with the looking, never by itself.
    const marks = asked.split(/^-|\n(?=postgres)/).filter((one) => one.includes("create schema"));
    expect(marks.every((one) => one.includes("pg_class"))).toBe(true);
  }
  expect(run("throwaway.sh", ["mark"], "echo t").status).toBe(0);
});

test("and nothing is written where the check gets no answer", { timeout: 60_000 }, () => {
  for (const [script, args] of [
    ["throwaway.sh", ["check"]],
    ["copy-chain.sh", ["before"]],
    ["copy-chain.sh", ["run"]],
    ["race-checks.sh", []],
    ["race-checks-test.sh", []],
  ] as const) {
    for (const psql of ["exit 1", "exit 0", 'case "$ask" in *regnamespace*) echo t;; esac']) {
      const { status, asked } = run(script, [...args], psql);
      expect(status, `${script} ${psql}`).not.toBe(0);
      expect(asked, script).not.toMatch(/insert into|delete from|update |create /);
    }
  }
});
