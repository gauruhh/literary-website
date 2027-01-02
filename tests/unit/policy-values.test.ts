import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { policyValues as values } from "@/config/policy-values";
import privacyEn from "@/features/legal/texts/privacy-en";
import privacyNe from "@/features/legal/texts/privacy-ne";
import termsEn from "@/features/legal/texts/terms-en";
import termsNe from "@/features/legal/texts/terms-ne";
import { CHOICE_SECONDS } from "@/features/consent/choice";
import { QUIET } from "@/features/support/quiet";
import en from "../../messages/en.json";
import ne from "../../messages/ne.json";

/*
 * What the policies promise is what the site and the database do (owner, 2026-12-30). A number that
 * is changed in one place only fails here. Nothing here says whether a promise is lawful.
 */
const digits = (value: number | string) =>
  String(value).replace(/\d/g, (digit) => "०१२३४५६७८९"[Number(digit)]!);
const DIR = join(process.cwd(), "supabase/migrations");
const migrations = readdirSync(DIR)
  .sort()
  .map((file) => readFileSync(join(DIR, file), "utf8"));
/** The newest definition of a database function: a later migration replaces an earlier one. */
const sql = (name: string) => {
  const found = migrations.flatMap((text) => [
    ...text.matchAll(
      new RegExp(
        `create (?:or replace )?function ${name.replace(".", "\\.")}\\([\\s\\S]*?\\n\\$\\$;`,
        "g",
      ),
    ),
  ]);
  expect(found, name).not.toHaveLength(0);
  return found.at(-1)![0];
};
const item = (text: string, start: string) => {
  const line = text.split("\n").find((one) => one.startsWith(`- ${start}`));
  expect(line, start).toBeDefined();
  return line!;
};

describe("the periods", () => {
  const kept = Object.fromEntries(
    [...sql("private.kept_for").matchAll(/when '(\w+)' then interval '(\d+) (days|months)'/g)].map(
      ([, name, count, unit]) => [name, `${count} ${unit}`],
    ),
  );
  const names = [...sql("private.retention_names").matchAll(/'(\w+)'/g)].map(([, name]) => name);

  it("are the same in the database and here, none missing on either side", () => {
    expect(kept).toEqual({
      security: `${values.securityDays} days`,
      sign_ins: `${values.securityDays} days`,
      unconfirmed: `${values.registrationDays} days`,
      support: `${values.supportMonths} months`,
      support_unconfirmed: `${values.supportUnconfirmedDays} days`,
      notices: `${values.noticesDays} days`,
      reports: `${values.reportsDays} days`,
      evidence: `${values.evidenceDays} days`,
      flags: `${values.flagsDays} days`,
      archive: `${values.archiveDays} days`,
      email: `${values.emailDays} days`,
      analytics: `${values.analyticsMonths} months`,
      barred: `${values.barredMonths} months`,
      deletions: `${values.deletionDays} days`,
    });
    expect(names.toSorted()).toEqual(Object.keys(kept).toSorted());
  });

  it("are written in the privacy policy in both languages", () => {
    for (const [english, nepali, count, unit] of [
      [
        "Contact messages, help requests",
        "सम्पर्क सन्देश, सहायताका अनुरोध",
        values.supportMonths,
        "months",
      ],
      ["Registrations whose", "इमेल ठेगाना कहिल्यै", values.registrationDays, "days"],
      ["Encrypted copies of that list", "त्यस सूचीका इन्क्रिप्ट", values.backupAutomaticDays, "days"],
      ["Security logs", "वेबसाइटले राख्ने सुरक्षासम्बन्धी अभिलेख", values.securityDays, "days"],
      ["Notifications in your account", "तपाईंको खाताका सूचना", values.noticesDays, "days"],
      ["Reports about comments", "टिप्पणीसम्बन्धी उजुरी", values.reportsDays, "days"],
      ["The words of a comment", "मैले लुकाएका वा हटाएका टिप्पणीका शब्द", values.evidenceDays, "days"],
      ["Signs of unusual activity", "असामान्य गतिविधिका सङ्केत", values.flagsDays, "days"],
      ["The record that an email", "इमेल पठाइएको अभिलेख", values.emailDays, "days"],
      ["Decisions about an account", "खातासम्बन्धी निर्णय", values.archiveDays, "days"],
      ["If a permanently suspended", "स्थायी रूपमा निलम्बित खाता", values.barredMonths, "months"],
      ["A list of deletions", "मेटाइएका कुराको सूची", values.deletionDays, "days"],
      ["Backup copies", "मेटाइएका विवरणका जगेडा प्रतिलिपि", values.backupAutomaticDays, "days"],
      ["Backup copies", "मेटाइएका विवरणका जगेडा प्रतिलिपि", values.backupPersonalDays, "days"],
      ["Statistics that contain", "दैनिक जम्मा सङ्ख्या", values.analyticsMonths, "months"],
    ] as const) {
      expect(item(privacyEn, english)).toContain(`${count} ${unit}`);
      expect(item(privacyNe, nepali)).toContain(
        `${digits(count)} ${unit === "days" ? "दिन" : "महिना"}`,
      );
    }
    expect(privacyEn).toContain(`daily totals for ${values.analyticsMonths} months`);
    expect(privacyNe).toContain(`${digits(values.analyticsMonths)} महिनासम्म`);
  });

  it("have no open end: every list line of section 6 names one", () => {
    for (const [text, period] of [
      [privacyEn, /\d+ (days|months)|until they are closed/],
      [privacyNe, /[०-९]+ (दिन|महिना)|बन्द नभएसम्म/],
    ] as const) {
      const section = text.split("\n## ")[6]!;
      for (const line of section.split("\n").filter((one) => one.startsWith("- "))) {
        expect(line).toMatch(period);
      }
    }
  });
});

describe("the other numbers", () => {
  it("a resolved request, and reminders about open ones", () => {
    expect(sql("private.support_status")).toContain(`interval '${values.supportReopenDays} days'`);
    const quiet = sql("private.support_quiet");
    const [privacyStep, otherStep] = [values.privacyReminderDays[0], values.supportReminderDays[0]];
    expect(quiet).toContain(`then ${privacyStep} else ${otherStep} end as step`);
    expect([...values.privacyReminderDays, ...values.supportReminderDays]).toEqual([
      ...[1, 2, 3].map((n) => n * privacyStep),
      ...[1, 2, 3].map((n) => n * otherStep),
    ]);
    expect(Object.keys(QUIET).map(Number)).toEqual([
      ...values.privacyReminderDays,
      ...values.supportReminderDays,
    ]);
    const [a, b, c] = values.privacyReminderDays;
    const [d, e, f] = values.supportReminderDays;
    expect(item(privacyEn, "Help requests that are still")).toContain(`${a}, ${b} and ${c} days`);
    expect(item(privacyEn, "Help requests that are still")).toContain(`${d}, ${e} and ${f} days`);
    const open = item(privacyNe, "टुङ्गो नलागेका");
    expect(open).toContain(`${digits(a)}, ${digits(b)} र ${digits(c)} दिन`);
    expect(open).toContain(`${digits(d)}, ${digits(e)} र ${digits(f)} दिन`);
    expect(item(privacyEn, "Contact messages")).toContain(`for ${values.supportReopenDays} days`);
    for (const [text, count] of [
      [en.Support.kept, `${values.supportReopenDays} days`],
      [en.Support.kept, `${values.supportMonths} months`],
      [en.Mail.supportReopen, `${values.supportReopenDays} days`],
      [ne.Support.kept, `${digits(values.supportReopenDays)} दिन`],
      [ne.Support.kept, `${digits(values.supportMonths)} महिना`],
      [ne.Mail.supportReopen, `${digits(values.supportReopenDays)} दिन`],
      [en.Notifications.kept, `${values.noticesDays} days`],
      [ne.Notifications.kept, `${digits(values.noticesDays)} दिन`],
      [en.Account.deleteExceptions, `${values.supportMonths} months`],
      [en.Account.deleteExceptions, `${values.backupAutomaticDays} days`],
      [en.Account.deleteExceptions, `${values.backupPersonalDays} days`],
      [ne.Account.deleteExceptions, `${digits(values.supportMonths)} महिना`],
      [ne.Account.deleteExceptions, `${digits(values.backupAutomaticDays)} दिन`],
      [ne.Account.deleteExceptions, `${digits(values.backupPersonalDays)} दिन`],
    ]) {
      expect(text).toContain(count);
    }
  });

  it("the time for an appeal", () => {
    expect(sql("private.appeal_decision")).toContain(`interval '${values.appealDays} days'`);
    for (const text of [termsEn, en.Decision.appealOnce, en.Mail.appealHow]) {
      expect(text).toContain(`within ${values.appealDays} days`);
    }
    for (const text of [termsNe, ne.Decision.appealOnce, ne.Mail.appealHow]) {
      expect(text).toContain(`${digits(values.appealDays)} दिनभित्र`);
    }
  });

  it("the age, the notice of a change and the choice about statistics", () => {
    for (const text of [privacyEn, termsEn, en.Account.ageConfirm]) {
      expect(text).toContain(String(values.minimumAge));
    }
    for (const text of [privacyNe, termsNe, ne.Account.ageConfirm]) {
      expect(text).toContain(`${digits(values.minimumAge)} वर्ष`);
    }
    expect(
      migrations.some((text) => text.includes(`interval '${values.policyNoticeDays} days'`)),
    ).toBe(true);
    for (const text of [privacyEn, termsEn]) {
      expect(text).toContain(`at least ${values.policyNoticeDays} days before`);
    }
    for (const text of [privacyNe, termsNe]) {
      expect(text).toContain(`कम्तीमा ${digits(values.policyNoticeDays)} दिनअघि`);
    }
    expect(CHOICE_SECONDS).toBe(values.cookieChoiceMonths * (365 / 12) * 24 * 60 * 60);
    expect(privacyEn).toContain(`for ${values.cookieChoiceMonths} months on this browser`);
    expect(privacyNe).toContain(`${digits(values.cookieChoiceMonths)} महिनासम्म`);
  });

  it("the short-lived technical records", () => {
    const jobs = sql("private.run_jobs");
    for (const [table, period] of [
      ["support_events", "1 hour"],
      ["comment_attempts", "1 day"],
      ["rate_events", "2 days"],
      ["report_events", "2 days"],
      ["work_key_failures", "2 days"],
    ]) {
      expect(jobs).toMatch(new RegExp(`private\\.${table} \\w where [^;]*interval '${period}'`));
    }
    for (const period of ["1 hour", "up to 2 days", "1 day", "until the end of the next day"]) {
      expect(privacyEn).toContain(`— ${period}`);
    }
    for (const period of ["१ घण्टा", "बढीमा २ दिन", "१ दिन", "भोलिपल्टको अन्त्यसम्म"]) {
      expect(privacyNe).toContain(`— ${period}`);
    }
  });
});

describe("the backups", () => {
  it("automatic ones end when the policy says", () => {
    const workflow = readFileSync(join(process.cwd(), ".github/workflows/backup.yml"), "utf8");
    const days = [...workflow.matchAll(/retention-days: (\d+)/g)].map(([, count]) => Number(count));
    expect(days.length).toBeGreaterThan(0);
    expect(Math.max(...days)).toBeLessThanOrEqual(
      Math.max(values.backupAutomaticDays, values.backupPersonalDays),
    );
    expect(days[0]).toBe(values.backupAutomaticDays);
  });
});

describe("the words", () => {
  it("name no provider in the public policies", () => {
    for (const text of [privacyEn, privacyNe, termsEn, termsNe]) {
      expect(text).not.toMatch(/Supabase|Gmail|Google|Vercel|GitHub|Resend|Cloudflare/i);
    }
  });
  it("promise neither everything nor complete anonymity", () => {
    expect(en.Account.exportIntro).not.toMatch(/everything|\ball\b/i);
    expect(ne.Account.exportIntro).not.toMatch(/सबै/);
    expect(`${en.Account.deleteIntro} ${privacyEn}`).not.toMatch(
      /immediately (erase|delete)|deleted immediately|(is|are) (completely )?anonymous/i,
    );
  });
});

describe("both languages", () => {
  const numbers = (line: string) =>
    [...line.replace(/[०-९]/g, (digit) => String("०१२३४५६७८९".indexOf(digit))).matchAll(/\d+/g)]
      .map(([number]) => Number(number))
      .sort((a, b) => a - b);
  const kind = (line: string) => /^(#+|-) /.exec(line)?.[1] ?? "paragraph";

  it.each([
    ["Privacy Policy", privacyEn, privacyNe],
    ["Terms of Use", termsEn, termsNe],
  ])("%s: the same headings, paragraphs, lists and numbers, line by line", (_, en, ne) => {
    const [english, nepali] = [en, ne].map((text) =>
      text.split("\n").filter((line) => line.trim()),
    );
    expect(nepali!.length).toBe(english!.length);
    english!.forEach((line, index) => {
      const other = nepali![index]!;
      const place = `line ${index + 1}: ${line.slice(0, 60)}`;
      expect(kind(other), place).toBe(kind(line));
      expect(numbers(other), place).toEqual(numbers(line));
      expect(other.split("**").length, place).toBe(line.split("**").length);
    });
  });
});
