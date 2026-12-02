import { useTranslations } from "next-intl";

/** Marks fixture content so it can never be mistaken for real literature. */
export function PlaceholderBadge({ className = "" }: { className?: string }) {
  const t = useTranslations("Work");
  return (
    <span
      className={`smallcaps inline-block rounded-sm border border-dashed border-ink-muted px-1.5 text-[0.75rem] leading-5 text-ink-muted ${className}`}
    >
      {t("placeholder")}
    </span>
  );
}
