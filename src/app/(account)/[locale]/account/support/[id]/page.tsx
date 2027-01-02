import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Leave } from "@/components/system/Leave";
import { Icon } from "@/components/ui/Icon";
import { markSeen } from "@/features/notifications/data";
import { accountReader } from "@/features/reader-auth/account-data";
import { RequestView } from "@/features/support/RequestView";
import { readRequest } from "@/features/support/shape";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Support"))("requestTitle") };
}

/** One of the reader's own requests. Somebody else's is not there. */
export default async function RequestPage({ params }: PageProps<"/[locale]/account/support/[id]">) {
  const { locale: asked, id } = await params;
  const locale = asked === "en" ? "en" : "ne";
  const signIn = `/${locale}/account/sign-in?next=${encodeURIComponent(`/${locale}/account/support/${id}`)}`;
  const reader = await accountReader();
  if (!reader) return <Leave to={signIn} />;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await reader.supabase.rpc("support_open", { p_id: id });
  const request = readRequest(data);
  if (!request) notFound();
  await markSeen(reader.supabase, id);
  const t = await getTranslations("Support");
  return (
    <section
      className="focused request"
      data-account=""
      aria-labelledby="request-title"
      data-testid="request"
    >
      <Link href="/account/support" className="account-back focused-back">
        <Icon name="left" className="site-icon" />
        {t("mine")}
      </Link>
      <h1 id="request-title">{t("requestTitle")}</h1>
      <RequestView request={request} locale={locale} signInHref={signIn} />
    </section>
  );
}
