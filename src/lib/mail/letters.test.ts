import { describe, expect, it, vi } from "vitest";
import { LEVELS } from "@/features/decisions/decision";
import type { DueMail } from "./letters";

vi.mock("server-only", () => ({}));
const { writeLetter } = await import("./letters");

/* Every email of the site, in both languages. Made-up names and titles only. */
const SITE = "https://site.example.org";
const NOW = new Date("2027-01-05T00:00:00Z");
const ID = "11111111-1111-4111-8111-111111111111";
const TOKEN = "22222222-2222-4222-8222-222222222222";
const mail = (kind: string, detail: object, extra: Partial<DueMail> = {}): DueMail => ({
  kind,
  locale: "en",
  detail,
  token: null,
  ...extra,
});
const write = (row: DueMail) => writeLetter(row, SITE, NOW);
const reply = (n: number) => ({
  comment: ID.replace("1", String(n)),
  reader: `Placeholder ${n}`,
  title: `Placeholder work ${n}`,
});

describe("reply emails", () => {
  it("name who and where, lead to the reply, and can be switched off", async () => {
    const one = await write(mail("replies", { replies: [reply(3)] }, { token: TOKEN }));
    expect(one!.text).toContain("Placeholder 3 replied to your comment on Placeholder work 3");
    expect(one!.text).toContain(`${SITE}/en/account/notifications/reply/${reply(3).comment}`);
    expect(one!.text).toContain(`${SITE}/en/account/preferences`);
    expect(one!.text).toContain(`${SITE}/en/reply-emails?stop=${TOKEN}`);
    expect(one!.unsubscribe).toBe(`${SITE}/api/reply-emails?stop=${TOKEN}`);
  });

  it("put several into one email, and never carry what somebody wrote", async () => {
    const some = await write(
      mail(
        "replies",
        { replies: [{ ...reply(3), body: "Placeholder words" }, reply(4)] },
        { token: TOKEN },
      ),
    );
    expect(some!.subject).toContain("2");
    expect(some!.text).toContain("Placeholder 4");
    expect(some!.text + some!.html).not.toContain("Placeholder words");
  });

  it("are not written with nobody left in them, or without the way to stop them", async () => {
    expect(await write(mail("replies", { replies: [] }, { token: TOKEN }))).toBeNull();
    expect(await write(mail("replies", { replies: [reply(3)] }))).toBeNull();
  });

  it("leave out a title that may not be told", async () => {
    const row = { ...reply(3), title: null };
    const letter = await write(mail("replies", { replies: [row] }, { token: TOKEN }));
    expect(letter!.text).toContain("Placeholder 3 replied to your comment.");
  });
});

describe("decisions", () => {
  it("say what, why, until when, and how to appeal, on every level and in both languages", async () => {
    for (const locale of ["en", "ne"]) {
      const subjects = new Set<string>();
      for (const level of LEVELS) {
        const letter = await write(
          mail(
            "decision",
            {
              id: ID,
              level,
              reason: "Placeholder reason",
              ends: level > 1 && level < 5 ? "2027-01-12T00:00:00Z" : null,
            },
            { locale },
          ),
        );
        subjects.add(letter!.subject);
        expect(letter!.text).toContain("> Placeholder reason");
        expect(letter!.text).toContain(`${SITE}/${locale}/account/notices/${ID}`);
        expect(/12 January|१२ जनवरी/.test(letter!.text), `${locale} ${level}`).toBe(
          level > 1 && level < 5,
        );
        // Important messages are not optional: nothing to unsubscribe from.
        expect(letter!.unsubscribe).toBeUndefined();
      }
      expect(subjects.size).toBe(5);
    }
  });

  it("tell every change and every answer", async () => {
    const say = async (kind: string, how: string) =>
      (await write(
        mail(kind, { id: ID, level: 3, how, answer: "Placeholder answer", reason: "R" }),
      ))!;
    for (const how of ["reduced", "ended_early", "reversed"]) {
      expect((await say("decision_changed", how)).subject).not.toMatch(/changed\./);
    }
    expect((await say("decision_over", "time_over")).subject).not.toMatch(/changed\./);
    for (const how of ["upheld", "reduced", "overturned"]) {
      expect((await say("appeal_answered", how)).text).toContain("> Placeholder answer");
    }
    expect((await say("appeal_answered", "reopened")).text).not.toContain("Placeholder answer");
  });
});

describe("help requests and policies", () => {
  it("lead a reader to the account and a guest through their own link", async () => {
    const detail = { id: ID, ref: "GAU-2026-00125", status: "waiting" };
    const reader = await write(mail("support_reply", detail));
    expect(reader!.text).toContain(`${SITE}/en/account/support/${ID}`);
    const key = "a".repeat(64);
    for (const kind of ["support_received", "support_confirm", "support_reply", "support_status"]) {
      const guest = await write(mail(kind, { ...detail, key }));
      expect(guest!.subject).toContain("GAU-2026-00125");
      expect(guest!.text).toContain(`${SITE}/en/help/request/open?key=${key}`);
      expect(guest!.text).not.toContain("/account/");
    }
  });

  it("say what changed in a policy, from when, in the reader's language", async () => {
    const detail = {
      policy: "terms",
      version: "2.0",
      effective: "2027-01-19T00:00:00Z",
      summary_en: "Placeholder summary",
      summary_ne: "नमुना सारांश",
    };
    const en = await write(mail("policy", detail));
    expect(en!.text).toContain("> Placeholder summary");
    expect(en!.text).toContain("19 January 2027");
    const ne = await write(mail("policy", detail, { locale: "ne" }));
    expect(ne!.text).toContain("> नमुना सारांश");
    expect(ne!.text).toContain(`${SITE}/ne/terms/versions/2.0`);
  });

  it("tell the author which case, never its words", async () => {
    const detail = {
      ref: "GAU-2026-00125",
      category: "concern",
      priority: "urgent",
      body: "Secret",
    };
    const letter = await write(mail("author_support", detail, { locale: null }));
    expect(letter!.subject).toBe("Urgent: new help request GAU-2026-00125");
    expect(letter!.text).toContain("/admin/support/GAU-2026-00125");
    expect(letter!.text).not.toContain("Secret");
    const appeal = await write(mail("author_appeal", {}, { locale: null }));
    expect(appeal!.text).toContain("/admin/moderation?view=appeals");
  });
});

describe("any letter", () => {
  it("shows names and titles as text and keeps its subject on one line", async () => {
    const row = { ...reply(3), reader: '<b>"x"</b>', title: "One\nBcc: x@example.org" };
    const letter = await write(mail("replies", { replies: [row] }, { token: TOKEN }));
    expect(letter!.html).toContain("&lt;b&gt;&quot;x&quot;&lt;/b&gt;");
    expect(letter!.html).not.toContain("<b>");
    expect(letter!.subject).not.toMatch(/[\r\n]/);
  });

  it("is not written for a kind or a row this version does not understand", async () => {
    expect(await write(mail("something", {}))).toBeNull();
    expect(await write(mail("decision", { level: 9, id: ID }))).toBeNull();
    expect(await write(mail("support_reply", {}))).toBeNull();
  });
});

describe("a refused registration", () => {
  it("says neither whether an account exists nor why, and where to ask", async () => {
    for (const locale of ["en", "ne"] as const) {
      const letter = await write(mail("registration_refused", {}, { locale }));
      expect(letter!.text).toContain(`${SITE}/${locale}/help`);
      expect(letter!.html).toContain(`lang="${locale}"`);
    }
    const letter = await write(mail("registration_refused", {}));
    // The owner's exact words (2026-12-30).
    for (const words of [
      "We couldn’t complete your registration request.",
      "If you believe this is a mistake, please contact Help & Support.",
      "If you didn’t request registration, no action is needed.",
    ]) {
      expect(letter!.text).toContain(words);
    }
    for (const locale of ["en", "ne"] as const) {
      const { subject, text } = (await write(mail("registration_refused", {}, { locale })))!;
      expect(subject + text).not.toMatch(/suspend|permanent|already|exist|निलम्ब|स्थायी|पहिल्यै/i);
    }
  });
});
