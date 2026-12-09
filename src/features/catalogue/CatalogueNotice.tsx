import { useTranslations } from "next-intl";

/** Shown in place of a listing while it loads, or when it cannot be read. */
export function CatalogueNotice({ state }: { state: "loading" | "unavailable" }) {
  const t = useTranslations("Catalogue");
  return (
    <p
      className="py-10 text-ink-muted"
      role={state === "unavailable" ? "status" : undefined}
      data-testid={`catalogue-${state}`}
    >
      {t(state)}
    </p>
  );
}
