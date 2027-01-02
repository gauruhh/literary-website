"use client";

import { useEffect } from "react";
import { Logo } from "@/components/layout/Logo";
import { useFormAction } from "@/lib/react/use-form-action";
import { acceptTerms, type TermsState } from "./actions";
import type { TermsOffer } from "./data";
import { WaysOut } from "./WaysOut";

/**
 * The question itself (the owner's design, 2026-12-28), in the pop-up and on its own page: what
 * changed, since when, the whole text, one button to accept; and for whoever does not want to:
 * signing out, a copy of the data, deleting the account.
 */
export function TermsCard({
  offer,
  locale,
  onAccepted,
}: {
  offer: TermsOffer;
  locale: string;
  onAccepted?: () => void;
}) {
  const form = useFormAction<TermsState>(acceptTerms, { problem: "failed" });
  const { words } = offer;
  const { ok, problem } = form.state;
  useEffect(() => {
    if (!ok) return;
    window.dispatchEvent(new Event("reader-badge"));
    onAccepted?.();
  }, [ok, onAccepted]);
  return (
    <div className="terms-card">
      <Logo name="smiley" />
      <h1 id="terms-title">{words.title}</h1>
      <p id="terms-lead">{words.lead}</p>
      <section className="notice-box" aria-labelledby="terms-summary">
        <h2 id="terms-summary">{words.summary}</h2>
        <p className="terms-summary">{offer.summary}</p>
        <p className="terms-date">{words.effective}</p>
      </section>
      <a href={`/${locale}/terms/versions/${offer.version}`} className="scarlet-link">
        {words.view}
      </a>
      <form action={form.action} onSubmit={form.onSubmit} data-testid="terms-form">
        <input type="hidden" name="version" value={offer.version} />
        <input type="hidden" name="locale" value={locale} />
        <button
          type="submit"
          className="button button-wide"
          aria-disabled={form.pending || undefined}
          data-testid="terms-accept"
        >
          {form.pending ? words.accepting : words.accept}
        </button>
        <p role="alert" className="form-message" data-kind="problem">
          {problem && !form.pending ? words[problem] : null}
        </p>
      </form>
      <p className="terms-guest">{words.guest}</p>
      <WaysOut locale={locale} words={words} />
    </div>
  );
}
