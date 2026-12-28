import privacyEn from "./texts/privacy-en";
import privacyNe from "./texts/privacy-ne";
import termsEn from "./texts/terms-en";
import termsNe from "./texts/terms-ne";

/**
 * The privacy policy and the terms of use, read from the owner's own drafts (texts/). Only the
 * marks those files use are understood: a title, numbered sections, one level below them,
 * paragraphs, lists and bold words. The words themselves are never touched.
 */
export type PolicyName = "privacy" | "terms";
export type Block =
  { kind: "heading" | "paragraph"; text: string } | { kind: "list"; items: string[] };
export type Policy = {
  /** The line under a draft's title; empty in a published text, whose dates stand beside it. */
  status: string;
  intro: string;
  /** The summary: the paragraph the draft itself puts first and in bold. */
  glance: string;
  sections: { title: string; blocks: Block[] }[];
};

const TEXTS = {
  privacy: { en: privacyEn, ne: privacyNe },
  terms: { en: termsEn, ne: termsNe },
} as const;

/** The text in the repository: the draft, or the version that is published next. */
export const draft = (name: PolicyName, locale: "en" | "ne") => TEXTS[name][locale];

/** Only the line between the title and the introduction may say that this is a draft. */
const STATUS = /^(# [^\n]+\n{2,})\*\*[^*\n]+\*\*\n{2,}/;

/** A draft as it is published: every word of it except that line. */
export const withoutStatus = (text: string) => text.trim().replace(STATUS, "$1");

export function readPolicy(text: string): Policy {
  const status = /^# [^\n]+\n{2,}\*\*([^*\n]+)\*\*\n{2,}/.exec(text.trim())?.[1] ?? "";
  const parts = withoutStatus(text).split(/\n{2,}/);
  const [, intro = "", glance = "", ...rest] = parts;
  const sections: Policy["sections"] = [];
  for (const part of rest) {
    if (part.startsWith("## ")) {
      sections.push({ title: part.slice(3), blocks: [] });
      continue;
    }
    const blocks = sections.at(-1)!.blocks;
    if (part.startsWith("### ")) blocks.push({ kind: "heading", text: part.slice(4) });
    else if (part.startsWith("- ")) {
      const items = part.split("\n").map((line) => line.slice(2));
      const last = blocks.at(-1);
      // The drafts leave an empty line between some points of one list.
      if (last?.kind === "list") last.items.push(...items);
      else blocks.push({ kind: "list", items });
    } else blocks.push({ kind: "paragraph", text: part });
  }
  return { status, intro, glance, sections };
}

export const policy = (name: PolicyName, locale: "en" | "ne") => readPolicy(draft(name, locale));

/** A paragraph as plain and bold pieces, in order. */
export const pieces = (text: string) =>
  text
    .split(/\*\*(.+?)\*\*/)
    .map((words, index) => ({ words, bold: index % 2 === 1 }))
    .filter(({ words }) => words !== "");
