import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { hideRequest } from "@/features/support/actions";
import { readRequest } from "@/features/support/shape";
import { Link } from "@/i18n/navigation";
import { momentIn } from "@/lib/i18n/moment";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("supportTitle") };
}

/** The reader's own requests for help and where each one stands. */
export default async function SupportPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account/support">) {
  const locale = (await params).locale === "en" ? "en" : "ne";
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const all = (await searchParams).show === "hidden";
  const { data, error } = await reader.supabase.rpc("support_mine", { p_full: false });
  const requests = (data ?? []).map(readRequest).filter((request) => request !== null);
  const shown = requests.filter((request) => request.hidden === all);
  const hidden = requests.length - requests.filter((request) => !request.hidden).length;
  const t = await getTranslations("Support");
  return (
    <AccountShell locale={locale} reader={reader} section="supportTitle">
      {error ? (
        <p role="status" data-testid="support-unavailable">
          {t("notYet")}
        </p>
      ) : (
        <>
          <p className="account-lead">{t(all ? "hiddenIntro" : "mineIntro")}</p>
          {shown.length === 0 ? (
            <p className="empty-state" data-testid="support-empty">
              {t(all ? "noneHidden" : "none")}
            </p>
          ) : (
            <ul className="notices" data-testid="requests">
              {shown.map((request) => (
                <li key={request.id}>
                  <p className="notice-text">
                    <Link href={`/account/support/${request.id}`} className="scarlet-link">
                      {t(`category.${request.category}`)}
                    </Link>
                  </p>
                  <p className="notice-more">
                    {request.ref} · {t(`status.${request.status}`)}
                  </p>
                  <div className="notice-foot">
                    <time dateTime={request.last}>
                      {momentIn(request.last, "Asia/Kathmandu", locale).longDate}
                    </time>
                    {request.status === "resolved" || request.status === "closed" ? (
                      <form action={hideRequest} className="mark">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={request.id} />
                        <input type="hidden" name="hidden" value={request.hidden ? "0" : "1"} />
                        <button type="submit" className="scarlet-link">
                          {t(request.hidden ? "unhide" : "hide")}
                          <span className="sr-only">: {request.ref}</span>
                        </button>
                      </form>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="support-ways">
            <Link href="/help" className="button">
              {t("newRequest")}
            </Link>
            {all ? (
              <Link href="/account/support" className="scarlet-link">
                {t("showCurrent")}
              </Link>
            ) : hidden > 0 ? (
              <Link href="/account/support?show=hidden" className="scarlet-link">
                {t("showHidden")}
              </Link>
            ) : null}
          </p>
          <p className="field-hint">{t("kept")}</p>
        </>
      )}
    </AccountShell>
  );
}
