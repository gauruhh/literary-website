import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Leave } from "@/components/system/Leave";
import { isSocialKey } from "@/config/site";
import { destinationOf } from "@/features/elsewhere/destinations";
import { GuestPanel } from "@/features/reader-auth/GuestPanel";
import { verifiedUser } from "@/lib/auth/session";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/go/[network]">): Promise<Metadata> {
  const { network } = await params;
  return isSocialKey(network) ? { title: (await getTranslations("Social"))(network) } : {};
}

/**
 * Where a visitor without an account lands from one of the author's icons, and where they come
 * back to once they have signed in: this page then sends them on through /go/<network>, which
 * asks again who they are. The address elsewhere is never in this page.
 */
export default async function GoPage({ params }: PageProps<"/[locale]/go/[network]">) {
  const { locale, network } = await params;
  if (!isSocialKey(network)) notFound();
  const lang = locale === "en" ? "en" : "ne";
  const t = await getTranslations("Social");
  const signedIn = (await verifiedUser()) !== null;
  if (signedIn && destinationOf(network)) return <Leave to={`/go/${network}?lang=${lang}`} />;
  return (
    <div className="layout-reading members">
      {signedIn ? (
        <>
          <h1>{t(network)}</h1>
          <p className="access-notice" role="status" data-testid="social-unavailable">
            {t("unavailable")}
          </p>
        </>
      ) : (
        <GuestPanel
          locale={lang}
          returnPath={`/go/${network}`}
          title={(await getTranslations("Guest"))("socialTitle", { name: t(network) })}
          heading="h1"
        />
      )}
    </div>
  );
}
