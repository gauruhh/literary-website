import { useTranslations } from "next-intl";
import type { LiteraryForm } from "@/lib/content/types";

/** "Poetry", "Stories"… in small capitals, sepia: the running head above a title. */
export function FormLabel({ form, className = "" }: { form: LiteraryForm; className?: string }) {
  const t = useTranslations("Nav");
  return <p className={`smallcaps text-sm text-sepia-text ${className}`}>{t(form)}</p>;
}
