import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { Icon } from "@/components/ui/Icon";
import { catalogueEntry } from "@/features/access/reader-queries";
import { findNotice, markRead } from "@/features/notifications/data";
import { accountReader } from "@/features/reader-auth/account-data";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("notificationsTitle") };
}

/**
 * From a notice or an email to the reply in its conversation. The list holds a reply only while
 * this reader may see it (public, or a protected work they can open), so a deleted or hidden one,
 * and somebody else's, all end here with the same sentence.
 */
export default async function ReplyPage({
  params,
}: PageProps<"/[locale]/account/notifications/reply/[comment]">) {
  const { locale: asked, comment } = await params;
  const locale = asked === "en" ? "en" : "ne";
  const reader = await accountReader();
  if (!reader) {
    const back = encodeURIComponent(`/${locale}/account/notifications/reply/${comment}`);
    return <Leave to={`/${locale}/account/sign-in?next=${back}`} />;
  }
  const row = await findNotice(
    reader.supabase,
    (one) => one.kind === "reply" && one.comment_id === comment,
  );
  if (row?.work_slug) {
    await markRead(reader.supabase, [row]);
    const work = await catalogueEntry(row.work_slug);
    const page =
      work?.access_level === "public"
        ? `/${locale}/works/${row.work_slug}`
        : `/${locale}/account/read/${row.work_slug}`;
    return <Leave to={`${page}#comment-${comment}`} />;
  }
  const t = await getTranslations("Notifications");
  return (
    <section className="focused" data-account="" aria-labelledby="gone" data-testid="reply-gone">
      <h1 id="gone">{t("gone")}</h1>
      <p>
        <Link href="/account/notifications" className="scarlet-link">
          <Icon name="left" className="site-icon" />
          {t("back")}
        </Link>
      </p>
    </section>
  );
}
