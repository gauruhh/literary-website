import { useTranslations } from "next-intl";
import { FORM_ICON, Icon } from "@/components/ui/Icon";
import type { LiteraryForm } from "@/lib/content/types";

/** The literary form of one work: its outline icon and name, in the label style. */
export function FormIndicator({
  form,
  className = "",
}: {
  form: LiteraryForm;
  className?: string;
}) {
  const t = useTranslations("Work");
  return (
    <p className={`card-kicker ${className}`}>
      <Icon name={FORM_ICON[form]} className="site-icon" />
      {t(`form.${form}`)}
    </p>
  );
}
