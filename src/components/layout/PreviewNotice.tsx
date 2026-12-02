import { useTranslations } from "next-intl";

/** Always-visible reminder that Phase 1 shows placeholder content only. */
export function PreviewNotice() {
  const t = useTranslations("Preview");
  return (
    <p
      role="note"
      className="bg-ink px-5 py-1.5 text-center text-[0.8125rem] leading-snug text-paper"
    >
      {t("notice")}
    </p>
  );
}
