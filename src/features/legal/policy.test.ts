import { describe, expect, it } from "vitest";
import { pieces, policy, type PolicyName } from "./policy";
import privacyEn from "./texts/privacy-en";
import privacyNe from "./texts/privacy-ne";
import termsEn from "./texts/terms-en";
import termsNe from "./texts/terms-ne";

const RAW = { privacy: { en: privacyEn, ne: privacyNe }, terms: { en: termsEn, ne: termsNe } };

describe.each<PolicyName>(["privacy", "terms"])("the %s text", (name) => {
  it.each(["en", "ne"] as const)("loses no word of the owner's draft (%s)", (locale) => {
    const { status, intro, glance, sections } = policy(name, locale);
    const shown = [
      status,
      intro,
      glance,
      ...sections.flatMap((section) => [
        section.title,
        ...section.blocks.flatMap((block) => (block.kind === "list" ? block.items : block.text)),
      ]),
    ].join("\n");
    const words = (text: string) => text.replace(/^(?:#+|-) /gm, "").replaceAll("**", "");
    const plain = (text: string) => words(text).split(/\s+/).filter(Boolean).join(" ");
    // Everything but the title, which the page takes from its own name.
    expect(plain(shown)).toBe(plain(RAW[name][locale].replace(/^# .+\n/, "")));
  });

  it("is marked as a draft without a date", () => {
    expect(policy(name, "en").status).toBe("Draft for review · Effective date pending");
    expect(policy(name, "ne").status).toBe("समीक्षाका लागि मस्यौदा · लागू हुने मिति तय हुन बाँकी");
  });

  it("has the same eight sections and parts in both languages", () => {
    const shape = (locale: "en" | "ne") =>
      policy(name, locale).sections.map((section) =>
        section.blocks.map((block) => (block.kind === "list" ? block.items.length : block.kind)),
      );
    expect(shape("en")).toHaveLength(8);
    expect(shape("ne")).toEqual(shape("en"));
  });
});

it("tells bold words apart", () => {
  expect(pieces("Use **Help & Support** now.")).toEqual([
    { words: "Use ", bold: false },
    { words: "Help & Support", bold: true },
    { words: " now.", bold: false },
  ]);
  expect(pieces("**All of it.**")).toEqual([{ words: "All of it.", bold: true }]);
});
