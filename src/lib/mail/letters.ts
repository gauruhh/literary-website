import "server-only";
import { createTranslator } from "next-intl";
import { DECISION_CLOCK, isLevel } from "@/features/decisions/decision";
import { categoryName } from "@/features/support/categories";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { momentIn } from "@/lib/i18n/moment";
import type messagesEn from "../../../messages/en.json";
import { anchor, FALLBACK, layout, paragraph, quote, small, TAGLINE } from "./layout";

/**
 * The site's own emails (owner, 2026-12-28), from the rows of private.outbox. Each has the same
 * words as HTML and as plain text. Nothing in them comes from a comment or a conversation: only
 * names, titles, the author's own words about a decision and links that lead back to the site.
 */

type Locale = "ne" | "en";
export type DueMail = {
  kind: string;
  locale: string | null;
  detail: unknown;
  token: string | null;
};
export type Letter = { subject: string; html: string; text: string; unsubscribe?: string };

type Block =
  | { p: string }
  | { quote: string }
  | { small: string }
  | { href: string; words: string; small?: true };

const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
/** A subject is one line, whatever a title or a name contains. */
const oneLine = (value: string) => value.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").trim();

function letter(
  locale: Locale,
  site: string,
  now: Date,
  words: { subject: string; title?: string; blocks: Block[]; after?: Block[] },
  link?: { path: string; button: string },
): Letter {
  const title = words.title ?? words.subject;
  const href = link ? `${site}${link.path}` : undefined;
  const html = (blocks: Block[]) =>
    blocks
      .map((block) =>
        "p" in block
          ? paragraph(escape(block.p))
          : "quote" in block
            ? quote(escape(block.quote))
            : "href" in block
              ? (block.small ? small : paragraph)(anchor(escape(block.href), escape(block.words)))
              : small(escape(block.small)),
      )
      .join("\n");
  const text = (blocks: Block[]) =>
    blocks.map((block) =>
      "p" in block
        ? block.p
        : "quote" in block
          ? block.quote.replace(/^/gm, "> ")
          : "href" in block
            ? `${block.words}: ${block.href}`
            : block.small,
    );
  const after = words.after ?? [];
  return {
    subject: oneLine(words.subject),
    html: layout({
      lang: locale,
      title: escape(title),
      preview: escape(title),
      tagline: TAGLINE[locale],
      site: escape(site),
      body: html(words.blocks),
      ...(link && href
        ? {
            link: {
              href: escape(href),
              button: escape(link.button),
              fallback: FALLBACK[locale],
            },
          }
        : {}),
      after: html(after),
      year: now.getUTCFullYear(),
    }),
    text: [
      "Gauruh",
      title,
      ...text(words.blocks),
      ...(link ? [`${link.button}: ${href}`] : []),
      ...text(after),
      `© ${now.getUTCFullYear()} Gaurab Subedi`,
    ].join("\n\n"),
  };
}

type Facts = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/** The letter for one row, or null for a kind this version of the site does not know. */
export async function writeLetter(
  mail: DueMail,
  site: string,
  now = new Date(),
): Promise<Letter | null> {
  const locale: Locale = mail.locale === "en" ? "en" : "ne";
  const messages = (await import(`../../../messages/${locale}.json`)) as {
    default: typeof messagesEn;
  };
  const t = createTranslator({ locale, messages: messages.default, namespace: "Mail" });
  const decision = createTranslator({ locale, messages: messages.default, namespace: "Decision" });
  const support = createTranslator({ locale, messages: messages.default, namespace: "Support" });
  const detail = (mail.detail ?? {}) as Facts;
  const at = (iso: string) => momentIn(iso, DECISION_CLOCK, locale);
  const account = `/${locale}/account`;

  switch (mail.kind) {
    case "replies": {
      const replies = (Array.isArray(detail.replies) ? detail.replies : []) as Facts[];
      if (replies.length === 0 || !mail.token) return null;
      const path = (reply: Facts) => `${account}/notifications/reply/${text(reply.comment)}`;
      const blocks = replies.flatMap((reply): Block[] => {
        const reader = text(reply.reader) ?? "";
        const title = text(reply.title);
        const line = title ? t("replyLine", { reader, title }) : t("replyLineUntitled", { reader });
        return replies.length === 1
          ? [{ p: line }]
          : [{ p: line }, { href: `${site}${path(reply)}`, words: t("viewReply") }];
      });
      const stop = `${site}/${locale}/reply-emails?stop=${mail.token}`;
      return {
        ...letter(
          locale,
          site,
          now,
          {
            subject: t("repliesSubject", {
              count: replies.length,
              shown: toLocaleDigits(replies.length, locale),
            }),
            blocks,
            after: [
              { small: t("repliesWhy") },
              {
                href: `${site}${account}/preferences`,
                words: t("repliesPreferences"),
                small: true,
              },
              { href: stop, words: t("repliesStop"), small: true },
            ],
          },
          replies.length === 1
            ? { path: path(replies[0]!), button: t("viewReply") }
            : { path: `${account}/notifications`, button: t("allNotices") },
        ),
        unsubscribe: `${site}/api/reply-emails?stop=${mail.token}`,
      };
    }
    case "policy": {
      const policy = detail.policy === "privacy" ? "privacy" : "terms";
      const version = text(detail.version);
      const effective = text(detail.effective);
      const summary = text(detail[`summary_${locale}`]);
      if (!version || !effective || !summary) return null;
      return letter(
        locale,
        site,
        now,
        {
          subject: t(`policySubject.${policy}`),
          blocks: [
            {
              p: t("policyFrom", {
                version: toLocaleDigits(version, locale),
                date: at(effective).longDate,
              }),
            },
            { p: t("policyWhat") },
            { quote: summary },
          ],
          after: policy === "terms" ? [{ small: t("policyAccept") }] : [],
        },
        { path: `/${locale}/${policy}/versions/${version}`, button: t("policyRead") },
      );
    }
    case "decision":
    case "decision_changed":
    case "decision_over":
    case "appeal_answered": {
      const { level, id } = detail;
      const how = text(detail.how);
      if (!isLevel(level) || !text(id)) return null;
      const reason = text(detail.reason);
      const answer = text(detail.answer);
      const ends = text(detail.ends);
      const running = mail.kind === "decision" || how === "reduced" || how === "upheld";
      const key = mail.kind === "appeal_answered" && how === "reduced" ? "appealReduced" : how;
      const subject =
        mail.kind === "decision" ? decision(`title.${level}`) : decision(`changed.${key}` as never);
      return letter(
        locale,
        site,
        now,
        {
          subject,
          blocks: [
            ...(mail.kind === "decision" && reason
              ? [{ p: t("reasonLead") }, { quote: reason }]
              : []),
            ...(mail.kind === "appeal_answered" && answer && how !== "reopened"
              ? [{ p: t("answerLead") }, { quote: answer }]
              : []),
            ...(running && mail.kind !== "decision" ? [{ p: decision(`title.${level}`) }] : []),
            ...(running ? [{ p: decision(`scope.${level}`) }] : []),
            ...(running && ends && Date.parse(ends) > now.getTime()
              ? [{ p: t("until", { date: at(ends).longDate, time: at(ends).time }) }]
              : []),
            ...(how === "reversed" ||
            how === "overturned" ||
            how === "ended_early" ||
            how === "time_over"
              ? [{ p: decision("free") }]
              : []),
          ],
          after: mail.kind === "decision" ? [{ small: t("appealHow") }] : [],
        },
        { path: `${account}/notices/${text(id)}`, button: t("openNotice") },
      );
    }
    case "support_received":
    case "support_confirm":
    case "support_reply":
    case "support_status": {
      const ref = text(detail.ref);
      const id = text(detail.id);
      if (!ref || !id) return null;
      const key = text(detail.key);
      const link = {
        path: key ? `/${locale}/help/request/open?key=${key}` : `${account}/support/${id}`,
        button: mail.kind === "support_confirm" ? t("confirmButton") : t("openRequest"),
      };
      const status = text(detail.status);
      const name = status ? support(`status.${status}` as never) : "";
      const reopen: Block[] = status === "resolved" ? [{ p: t("supportReopen") }] : [];
      const guest: Block[] = key ? [{ small: t("guestLink") }] : [];
      const reference = { p: t("reference", { ref }) };
      if (mail.kind === "support_received") {
        return letter(
          locale,
          site,
          now,
          {
            subject: t("receivedSubject", { ref }),
            title: t("received"),
            blocks: [reference, { p: t("respond") }],
            after: guest,
          },
          link,
        );
      }
      if (mail.kind === "support_confirm") {
        return letter(
          locale,
          site,
          now,
          {
            subject: t("confirmSubject", { ref }),
            blocks: [{ p: t("confirmText") }],
            after: [{ small: t("notYou") }],
          },
          link,
        );
      }
      return letter(
        locale,
        site,
        now,
        mail.kind === "support_reply"
          ? {
              subject: t("supportReplySubject", { ref }),
              blocks: [{ p: t("supportReplyText") }, ...reopen],
              after: guest,
            }
          : {
              subject: t("supportStatusSubject", { ref, status: name }),
              blocks: [{ p: t("supportStatusText", { status: name }) }, ...reopen],
              after: guest,
            },
        link,
      );
    }
    // Somebody tried to register with the address of a permanently suspended account.
    case "registration_refused":
      return letter(
        locale,
        site,
        now,
        {
          subject: t("refusedSubject"),
          blocks: [{ p: t("refusedText") }, { p: t("refusedHelp") }],
          after: [{ small: t("refusedNotYou") }],
        },
        { path: `/${locale}/help`, button: t("refusedButton") },
      );
    // To the author: which case, never what it says.
    case "author_appeal":
      return letter(
        "en",
        site,
        now,
        {
          subject: "An appeal is waiting for your answer",
          blocks: [{ p: "A reader has appealed a decision on their account." }],
        },
        { path: "/admin/moderation?view=appeals", button: "Open the appeals" },
      );
    case "author_support":
    case "author_support_reply": {
      const ref = text(detail.ref);
      if (!ref) return null;
      const urgent = detail.priority === "urgent" ? "Urgent: " : "";
      const about = categoryName(text(detail.category));
      return letter(
        "en",
        site,
        now,
        {
          subject:
            mail.kind === "author_support"
              ? `${urgent}new help request ${ref}`
              : `${urgent}${detail.reopened ? "reopened" : "new answer"}: ${ref}`,
          title:
            mail.kind === "author_support"
              ? "A new help request"
              : detail.reopened
                ? "A request was opened again"
                : "A new answer to a request",
          blocks: [{ p: `Reference: ${ref}` }, { p: `About: ${about}` }],
        },
        { path: `/admin/support/${ref}`, button: "Open the request" },
      );
    }
    default:
      return null;
  }
}
