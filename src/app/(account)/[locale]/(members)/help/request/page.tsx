import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { after } from "next/server";
import { leaveRequest } from "@/features/support/actions";
import { guestKey } from "@/features/support/guest";
import { RequestView } from "@/features/support/RequestView";
import { readRequest } from "@/features/support/shape";
import { Link } from "@/i18n/navigation";
import { deliverMail } from "@/lib/mail/deliver";
import { createSupabaseSiteClient } from "@/lib/supabase/site";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getTranslations("Support"))("requestTitle"),
    robots: { index: false, follow: false },
  };
}

/** A guest's request, opened with the link from an email. Opening it the first time confirms it. */
export default async function GuestRequestPage({ params }: PageProps<"/[locale]/help/request">) {
  const locale = (await params).locale === "en" ? "en" : "ne";
  const t = await getTranslations("Support");
  const key = await guestKey();
  const site = key ? createSupabaseSiteClient() : null;
  const { data } = site ? await site.rpc("support_open", { p_key: key! }) : { data: null };
  const request = readRequest(data);
  if (!request) {
    return (
      <section className="focused help" aria-labelledby="request-title" data-testid="link-over">
        <h1 id="request-title">{t("requestTitle")}</h1>
        <p role="status">{t("linkOver")}</p>
        <p>
          <Link href="/help" className="scarlet-link">
            {t("newRequest")}
          </Link>
        </p>
      </section>
    );
  }
  // The author hears about a request once its sender has confirmed it.
  after(() => deliverMail({ seconds: 10 }).catch(() => null));
  return (
    <section className="focused request" aria-labelledby="request-title" data-testid="request">
      <h1 id="request-title">{t("requestTitle")}</h1>
      <RequestView request={request} locale={locale} />
      <form action={leaveRequest} className="request-leave">
        <input type="hidden" name="locale" value={locale} />
        <button type="submit" className="scarlet-link">
          {t("leave")}
        </button>
        <p className="field-hint">{t("leaveHint")}</p>
      </form>
    </section>
  );
}
