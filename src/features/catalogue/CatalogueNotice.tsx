import { useTranslations } from "next-intl";

/** Shown in place of a listing while it loads, or when it cannot be read. */
export function CatalogueNotice({ state }: { state: "loading" | "unavailable" }) {
  const t = useTranslations("Catalogue");
  if (state === "unavailable") {
    return (
      <p
        className="layout-wide py-10 text-ink-muted"
        role="status"
        data-testid="catalogue-unavailable"
      >
        {t(state)}
      </p>
    );
  }
  return (
    // While loading, hold at least a screen's height: when the works stream in they replace
    // this in place, instead of pushing the visible footer down (CLS 0.65 on /en, Phase 4 R6).
    <div
      className="layout-wide system-screen brand-screen catalogue-loading min-h-svh"
      data-testid="catalogue-loading"
    >
      <p className="loading-words">{t(state)}</p>
      <p className="loading-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </p>
    </div>
  );
}
