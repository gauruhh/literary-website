import { useTranslations } from "next-intl";
import { Ornament } from "@/components/literary/Ornament";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("NotFound");
  return (
    <div className="mx-auto max-w-2xl px-5 py-24 text-center sm:px-8" data-testid="not-found">
      <Ornament className="mx-auto mb-8 text-sepia" />
      <h1 className="text-4xl text-ink sm:text-5xl">{t("title")}</h1>
      <p className="mt-5 text-ink-muted">{t("body")}</p>
      <p className="mt-8">
        <Link href="/" className="quiet-link text-sepia-text">
          {t("home")}
        </Link>
      </p>
    </div>
  );
}
