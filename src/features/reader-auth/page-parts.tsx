import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

/** Heading and the free-reading note shared by the account pages. */
export async function AccountHeading({ title, intro = false }: { title: string; intro?: boolean }) {
  const t = await getTranslations("Account");
  return (
    <header className="mb-8 space-y-3">
      <h1 className="text-[clamp(2rem,1.6rem+2vw,3rem)] leading-tight">{title}</h1>
      {intro ? <p className="text-ink-muted">{t("intro")}</p> : null}
    </header>
  );
}

/** A plain text link between the account pages (24 px target). */
export function AccountLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-6 items-center underline">
      {children}
    </Link>
  );
}
