import { useTranslations } from "next-intl";

/** Shown in place of a listing while it loads, or when it cannot be read. */
export function CatalogueNotice({ state }: { state: "loading" | "unavailable" }) {
  const t = useTranslations("Catalogue");
  return (
    <p
      // While loading, hold at least a screen's height: when the works stream in they replace
      // this in place, instead of pushing the visible footer down (CLS 0.65 on /en, Phase 4 R6).
      className={`layout-wide py-10 text-ink-muted${state === "loading" ? " min-h-svh" : ""}`}
      role={state === "unavailable" ? "status" : undefined}
      data-testid={`catalogue-${state}`}
    >
      {t(state)}
    </p>
  );
}
