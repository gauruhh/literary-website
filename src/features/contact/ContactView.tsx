import { getTranslations } from "next-intl/server";
import { GuestPanel } from "@/features/reader-auth/GuestPanel";
import { keptAnswer } from "@/lib/same-request";
import { ContactForm } from "./ContactForm";
import type { ContactState } from "./schema";

/**
 * Contact: a private message to the author, from a signed-in reader; a guest gets the sign-in
 * prompt in the form's place (owner, 2026-12-28). Whether sending is set up is the only thing the
 * page knows about it; the address and the provider stay on the server.
 */
export async function ContactView({
  locale,
  reader,
  available,
}: {
  locale: "ne" | "en";
  /** Confirmed for this request, or null for a guest. */
  reader: { name: string; email: string } | null;
  available: boolean;
}) {
  const t = await getTranslations("Contact");
  const connection = await getTranslations("Connection");
  const given = await keptAnswer<ContactState>();
  // The sign-in ended while a message was being written: the page is drawn again with the answer
  // (Supabase's cookie is cleared then), and the form has to stay, because the words are in it.
  const writer = reader ?? (given?.answer === "signIn" ? { name: "", email: "" } : null);
  return (
    <section className="layout-reading contact" aria-labelledby="contact-title">
      <h1 id="contact-title">{t("title")}</h1>
      <p className="contact-intro">{t("intro")}</p>
      {available ? null : (
        <p className="access-notice" role="status" data-testid="contact-unavailable">
          {t("unavailable")}
        </p>
      )}
      {writer ? (
        <ContactForm
          locale={locale}
          reader={{ name: writer.name, email: writer.email }}
          given={given}
          available={available}
          labels={{
            name: t("name"),
            email: t("email"),
            emailHint: t("emailHint"),
            message: t("message"),
            website: t("website"),
            submit: t("submit"),
            submitting: t("submitting"),
            sentTitle: t("sentTitle"),
            another: t("another"),
            answers: {
              sent: t("sent"),
              invalid: t("invalid"),
              failed: t("failed"),
              limited: t("limited"),
              unavailable: t("unavailable"),
              signIn: t("signIn"),
              age: t("age"),
              account: t("account"),
            },
            signInLink: t("signInLink"),
            ageLink: t("ageLink"),
            connection: { offline: connection("offline"), back: connection("back") },
          }}
        />
      ) : (
        <GuestPanel
          locale={locale}
          returnPath="/contact"
          title={(await getTranslations("Guest"))("contactTitle")}
          heading="h2"
        />
      )}
    </section>
  );
}
