import { useTranslations } from "next-intl";
import { ContactForm } from "./ContactForm";

/**
 * Contact: a private message to the author, without an account. Whether sending is set up is the
 * only thing the page knows about it; the address and the provider stay on the server.
 */
export function ContactView({ locale, available }: { locale: "ne" | "en"; available: boolean }) {
  const t = useTranslations("Contact");
  const connection = useTranslations("Connection");
  return (
    <section className="layout-reading contact" aria-labelledby="contact-title">
      <h1 id="contact-title">{t("title")}</h1>
      <p className="contact-intro">{t("intro")}</p>
      {available ? null : (
        <p className="access-notice" role="status" data-testid="contact-unavailable">
          {t("unavailable")}
        </p>
      )}
      <ContactForm
        locale={locale}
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
          },
          connection: { offline: connection("offline"), back: connection("back") },
        }}
      />
    </section>
  );
}
