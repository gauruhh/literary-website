import type { Mail } from "@/lib/mail/contact-mail";
import type { HelpRequest } from "./schema";
import type { Reason, Topic } from "./topics";

/** The author's own words for each kind of request (this mail is for the author only). */
const TOPIC: Record<Topic, string> = {
  account: "Account access",
  privacy: "Privacy concern",
  copyright: "Copyright complaint",
  safety: "Safety report",
};
const REASON: Record<Reason, string> = {
  signIn: "Cannot sign in",
  noEmail: "Did not get an email",
  misuse: "Someone else may be using the account",
  review: "Asks for a review of a decision",
  protected: "Lost access to a protected work",
  otherAccount: "Something else",
  access: "Wants to see their data",
  correct: "Wants their data corrected",
  delete: "Wants their data deleted",
  child: "A child may have registered",
  complaint: "Privacy complaint",
  owner: "Says it is their work",
  agent: "Acts for the rights holder",
  reader: "Noticed it as a reader",
  harassment: "Harassment or bullying",
  threat: "Threats",
  exposure: "Private information was shared",
  otherSafety: "Something else",
};

export function helpText(request: HelpRequest): Mail {
  return {
    subject: `Gauruh help: ${TOPIC[request.topic]} (${REASON[request.reason]})`,
    replyTo: request.email,
    lines: [
      `Topic: ${TOPIC[request.topic]}`,
      `About: ${REASON[request.reason]}`,
      ...(request.original ? [`Original work: ${request.original}`] : []),
      ...(request.page ? [`Page in question: ${request.page}`] : []),
      `Email for a reply: ${request.email}`,
      `Page: ${request.locale === "ne" ? "Nepali" : "English"}`,
      "",
      "Anyone can fill in this form and type any address. It does not prove who wrote it: check",
      "before you share or change anything about an account.",
      "",
      request.message,
    ],
  };
}
