import { useTranslations } from "next-intl";

export function SkipLink() {
  const t = useTranslations("Nav");
  return (
    <a
      href="#content"
      className="sr-only z-50 rounded bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      {t("skip")}
    </a>
  );
}
