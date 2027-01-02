import { useTranslations } from "next-intl";

/** Shown in place of a listing while it loads, or when it cannot be read. */
export function CatalogueNotice({ state }: { state: "loading" | "unavailable" }) {
  const t = useTranslations("Catalogue");
  const error = useTranslations("Error");
  if (state === "unavailable") {
    // The page and its title stand; only the list is missing. An empty address loads the same
    // page again, with its filters, and needs no script.
    return (
      <div
        className="layout-wide system-screen brand-screen"
        role="status"
        data-testid="catalogue-unavailable"
      >
        <h2>{error("title")}</h2>
        <p className="system-text">{t(state)}</p>
        <p className="system-actions">
          <a href="" className="button">
            {error("retry")}
          </a>
        </p>
      </div>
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
