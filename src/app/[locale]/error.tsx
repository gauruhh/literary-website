"use client";

import { useTranslations } from "next-intl";

export default function ErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("Error");
  return (
    <div role="alert" className="mx-auto max-w-2xl px-5 py-24 text-center sm:px-8">
      <h1 className="text-4xl text-ink">{t("title")}</h1>
      <p className="mt-5 text-ink-muted">{t("body")}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-8 rounded-full border border-ink-muted px-5 py-2 text-ink hover:bg-surface"
      >
        {t("retry")}
      </button>
    </div>
  );
}
