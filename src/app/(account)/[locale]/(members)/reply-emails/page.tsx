import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { stopReplyEmails } from "@/features/notifications/stop";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Stop"))("title") };
}

/**
 * From "Stop reply emails" in an email: one button, no sign-in. Opening the page changes nothing,
 * because mail programs open links by themselves; only the button does.
 */
export default async function StopPage({
  params,
  searchParams,
}: PageProps<"/[locale]/reply-emails">) {
  const locale = (await params).locale === "en" ? "en" : "ne";
  const { stop, done } = await searchParams;
  const t = await getTranslations("Stop");
  async function send(form: FormData) {
    "use server";
    const stopped = await stopReplyEmails(form.get("stop"));
    redirect(`/${locale}/reply-emails?done=${stopped ? "1" : "0"}`);
  }
  return (
    <section className="focused" aria-labelledby="stop-title" data-testid="stop">
      <h1 id="stop-title">{t(done === "1" ? "done" : "title")}</h1>
      {typeof stop === "string" ? (
        <>
          <p>{t("what")}</p>
          <form action={send}>
            <input type="hidden" name="stop" value={stop} />
            <button type="submit" className="button button-wide">
              {t("button")}
            </button>
          </form>
        </>
      ) : (
        <p role="status">{t(done === "1" ? "doneText" : "broken")}</p>
      )}
      <p>
        <Link href="/account/preferences#reply-emails" className="scarlet-link">
          {t("preferences")}
        </Link>
      </p>
    </section>
  );
}
