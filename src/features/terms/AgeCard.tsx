"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/layout/Logo";
import { useFormAction } from "@/lib/react/use-form-action";
import { declareAge, type AgeState } from "./actions";
import type { AgeQuestion } from "./data";
import { WaysOut } from "./WaysOut";

/**
 * The age, asked of an account that was made without the registration page: the same box and words as
 * there, in the frame of the question about updated Terms. No date of birth is asked for or kept.
 */
export function AgeCard({
  question,
  locale,
  onAccepted,
}: {
  question: AgeQuestion;
  locale: string;
  onAccepted?: () => void;
}) {
  const form = useFormAction<AgeState>(declareAge, { problem: "failed" });
  const [ticked, setTicked] = useState(false);
  const { words } = question;
  const { ok, problem } = form.state;
  const missing = problem === "missing" && !ticked;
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
      <form action={form.action} onSubmit={form.onSubmit} data-testid="age-form">
        <input type="hidden" name="locale" value={locale} />
        <div className="age">
          <label className="tick">
            <input
              type="checkbox"
              name="age"
              value="confirmed"
              checked={ticked}
              onChange={(event) => setTicked(event.currentTarget.checked)}
              aria-required="true"
              aria-invalid={missing || undefined}
              aria-describedby="age-hint age-problem"
            />
            <span>{words.confirm}</span>
          </label>
          <p id="age-hint" className="field-hint">
            {words.hint}
          </p>
        </div>
        <button
          type="submit"
          className="button button-wide"
          aria-disabled={form.pending || undefined}
          data-testid="age-accept"
        >
          {form.pending ? words.accepting : words.accept}
        </button>
        <p id="age-problem" role="alert" className="form-message" data-kind="problem">
          {!form.pending && (missing || problem === "failed") ? words[problem!] : null}
        </p>
      </form>
      <p className="terms-guest">{words.guest}</p>
      <WaysOut locale={locale} words={words} />
    </div>
  );
}
