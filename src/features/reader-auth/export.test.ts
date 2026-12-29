import type { User } from "@supabase/supabase-js";
import { createTranslator } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import ne from "../../../messages/ne.json";

/*
 * The reader's own copy of their information: which records it names, pages of long lists, pictures,
 * and what is said about the rest. Who may read which row is the database's (pgTAP, e2e-auth).
 */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  readPublicEnv: () => ({ NEXT_PUBLIC_SUPABASE_URL: "https://db.example.org" }),
}));
const openPicture = vi.fn(async (_client: unknown, id: string) =>
  id === FILE ? new Blob(["support picture"]) : null,
);
vi.mock("@/features/support/files", () => ({ openPicture }));

const ID = "11111111-1111-4111-8111-111111111111";
const FILE = "22222222-2222-4222-8222-222222222222";
const LOST = "33333333-3333-4333-8333-333333333333";
const { accountFiles, collectAccount, NOT_INCLUDED } = await import("./export");

let tables: Record<string, unknown[]>;
let answers: Record<string, unknown>;
let broken: string | null;
const asked: [string, string, unknown][] = [];
const supabase = {
  from(table: string) {
    let range: [number, number] | null = null;
    const rows = () => {
      if (broken === table) return { data: null, error: {} };
      const all = tables[table] ?? [];
      return { data: range ? all.slice(range[0], range[1] + 1) : all, error: null };
    };
    const chain = {
      select: () => chain,
      order: () => chain,
      eq: (column: string, value: unknown) => (asked.push([table, column, value]), chain),
      range: (from: number, to: number) => ((range = [from, to]), chain),
      maybeSingle: async () => {
        const { data, error } = rows();
        return { data: data?.[0] ?? null, error };
      },
      then: (done: (value: object) => unknown) => Promise.resolve(rows()).then(done),
    };
    return chain;
  },
  rpc: async (name: string) =>
    name in answers ? { data: answers[name], error: null } : { data: null, error: null },
} as never;
const user = { id: ID, email: "reader@example.org", created_at: "2027-01-01" } as User;
const words = (locale: "en" | "ne") =>
  createTranslator({
    locale,
    messages: (locale === "en" ? en : ne) as typeof en,
    namespace: "Export",
  }) as never;
const files = async (locale: "en" | "ne" = "en") => {
  const copy = await collectAccount(supabase, user);
  const made: Record<string, string> = {};
  const now = new Date("2027-01-05T00:00:00Z");
  for await (const { name, data } of accountFiles(supabase, copy!, words(locale), locale, now)) {
    made[name] = typeof data === "string" ? data : new TextDecoder().decode(data);
  }
  return made;
};

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", async () => new Response("profile picture"));
  asked.length = 0;
  broken = null;
  tables = {
    profiles: [{ display_name: "Placeholder", avatar_path: `${ID}/a.webp`, created_at: "x" }],
    profile_settings: [
      { preferred_locale: "en", reply_emails: true, age_declared: 13, age_declared_at: "2027" },
    ],
    comments: Array.from({ length: 1201 }, (_, index) => ({ id: index })),
  };
  answers = {
    my_records: {
      removed_comments: [{ body: "Placeholder gone" }],
      reports_sent: [{ category: "spam" }],
    },
    support_mine: [
      {
        id: ID,
        ref: "GAU-2027-00001",
        category: "privacy",
        status: "review",
        created: "x",
        last: "x",
        hidden: false,
        reopen_until: null,
        messages: [
          {
            id: ID,
            author: false,
            body: "Placeholder message",
            at: "x",
            files: [
              { id: FILE, width: 1, height: 1 },
              { id: LOST, width: 1, height: 1 },
            ],
          },
        ],
      },
    ],
  };
});

describe("the reader's own copy", () => {
  it("asks for this reader's rows only, all of them however long the list", async () => {
    const data = JSON.parse((await files())["account-data.json"]!);
    expect(data.comments).toHaveLength(1201);
    expect(asked.every(([, , value]) => value === ID)).toBe(true);
    expect(asked.map(([table]) => table)).toContain("reactions");
  });

  it("names every kind of record", async () => {
    const data = JSON.parse((await files())["account-data.json"]!);
    expect(data).toMatchObject({
      version: 2,
      account: { id: ID, email: "reader@example.org" },
      profile: { display_name: "Placeholder", picture: "pictures/profile.webp" },
      age_confirmation: { at_least: 13 },
      removed_comments: [{ body: "Placeholder gone" }],
      reports: [{ category: "spam" }],
      support_requests: [{ ref: "GAU-2027-00001" }],
    });
    for (const key of ["notifications", "terms_acceptances", "account_decisions", "appeals"]) {
      expect(data[key]).toEqual([]);
    }
    // The storage address holds the account's number and is of no use to the reader.
    expect(JSON.stringify(data)).not.toContain("a.webp");
    expect(Object.keys(data.not_included)).toEqual([...NOT_INCLUDED]);
  });

  it("holds the pictures and names the one that could not be read", async () => {
    const made = await files();
    expect(made["pictures/profile.webp"]).toBe("profile picture");
    expect(made["pictures/GAU-2027-00001-1.webp"]).toBe("support picture");
    expect(made).not.toHaveProperty("pictures/GAU-2027-00001-2.webp");
    expect(made["README.txt"]).toContain("- pictures/GAU-2027-00001-2.webp");
  });

  it("says in both languages what is not in it, and never that it is everything", async () => {
    for (const locale of ["en", "ne"] as const) {
      const readme = (await files(locale))["README.txt"]!;
      for (const reason of Object.values((locale === "en" ? en : ne).Export.not)) {
        expect(readme).toContain(reason);
      }
      expect(readme).toContain(`/${locale}/help`);
      expect(readme).not.toMatch(/everything|सबै कुरा/i);
    }
  });

  it("gives nothing rather than half when a list cannot be read", async () => {
    broken = "comments";
    expect(await collectAccount(supabase, user)).toBeNull();
  });

  it("works with the older database and without pictures", async () => {
    answers = {};
    tables.profiles = [{ display_name: "Placeholder", avatar_path: null, created_at: "x" }];
    tables.profile_settings = [{ preferred_locale: "en" }];
    const made = await files();
    expect(Object.keys(made)).toEqual(["account-data.json", "README.txt"]);
    expect(JSON.parse(made["account-data.json"]!)).toMatchObject({ age_confirmation: null });
    expect(made["README.txt"]).toContain("There are no pictures.");
  });
});
