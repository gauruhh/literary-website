"use client";

import { useMessages } from "next-intl";

export default function ErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // Fixed texts without placeholders: read directly, without the message formatter (OI-02).
  const { Error: text } = useMessages() as { Error: Record<"title" | "body" | "retry", string> };
  const t = (key: "title" | "body" | "retry") => text[key];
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
