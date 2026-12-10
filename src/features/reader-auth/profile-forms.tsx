"use client";

import { useActionState, useEffect, useId } from "react";
import { THEME_STORAGE_KEY } from "@/components/layout/ThemeScript";
import { useHydrated } from "@/lib/react/use-hydrated";
import {
  deleteAccount,
  updatePreferences,
  updateProfile,
  type ProfileFormState,
} from "./profile-actions";
import type { PreferredTheme, ProfileMessageKey } from "./profile-schema";

/*
 * Profile and data-rights forms (Phase 5 C2). Plain forms posting to Server Actions (they work
 * before hydration); `data-ready` marks hydration for the E2E tests. Strings come as props.
 */

export type ProfileFormLabels = {
  displayName: string;
  displayNameHint: string;
  preferredLocale: string;
  localeNames: { ne: string; en: string };
  preferredTheme: string;
  themeNames: Record<PreferredTheme, string>;
  password: string;
  deleteConfirm: string;
  save: string;
  saving: string;
  deleteButton: string;
  deleting: string;
  messages: Record<ProfileMessageKey, string>;
};

const input =
  "mt-1 block w-full rounded border border-parchment bg-paper px-3 py-2 text-ink " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text";
const button =
  "inline-flex min-h-11 items-center justify-center rounded bg-ink px-5 py-2 font-medium " +
  "text-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "focus-visible:outline-sepia-text disabled:opacity-60";
const dangerButton =
  "inline-flex min-h-11 items-center justify-center rounded border-2 border-danger px-5 py-2 " +
  "font-medium text-danger hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "focus-visible:outline-sepia-text disabled:opacity-60";

function Status({
  id,
  state,
  labels,
  testId,
}: {
  id: string;
  state: ProfileFormState;
  labels: ProfileFormLabels;
  testId: string;
}) {
  return (
    <p
      id={id}
      role={state.ok ? "status" : "alert"}
      data-testid={testId}
      className={`min-h-6 text-sm font-medium ${state.ok ? "text-ink" : "text-danger"}`}
    >
      {state.message ? labels.messages[state.message] : null}
    </p>
  );
}

export function ProfileForm({
  locale,
  displayName,
  labels,
}: {
  locale: string;
  displayName: string;
  labels: ProfileFormLabels;
}) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(updateProfile, {});
  const hydrated = useHydrated();
  const statusId = useId();
  const hintId = useId();
  return (
    <form
      action={action}
      className="space-y-3"
      aria-describedby={statusId}
      data-testid="profile-form"
      data-ready={hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      <label className="block">
        <span className="text-sm font-medium">{labels.displayName}</span>
        <input
          className={input}
          type="text"
          name="displayName"
          autoComplete="nickname"
          required
          maxLength={60}
          defaultValue={displayName}
          aria-describedby={hintId}
        />
      </label>
      <p id={hintId} className="text-sm text-ink-muted">
        {labels.displayNameHint}
      </p>
      <Status id={statusId} state={state} labels={labels} testId="profile-message" />
      <button type="submit" className={button} disabled={pending}>
        {pending ? labels.saving : labels.save}
      </button>
    </form>
  );
}

/** Applies a saved theme in this browser at once (the same key the header toggle uses). */
function applyTheme(theme: PreferredTheme) {
  try {
    if (theme === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage blocked: the page still follows the saved preference after reloading.
  }
  const resolved =
    theme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : theme;
  document.documentElement.dataset.theme = resolved;
}

export function PreferencesForm({
  locale,
  preferredLocale,
  preferredTheme,
  labels,
}: {
  locale: string;
  preferredLocale: "ne" | "en";
  preferredTheme: PreferredTheme;
  labels: ProfileFormLabels;
}) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(
    updatePreferences,
    {},
  );
  const hydrated = useHydrated();
  const statusId = useId();
  useEffect(() => {
    if (state.ok && state.theme) applyTheme(state.theme);
  }, [state]);

  return (
    <form
      action={action}
      className="space-y-4"
      aria-describedby={statusId}
      data-testid="preferences-form"
      data-ready={hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      <fieldset>
        <legend className="text-sm font-medium">{labels.preferredLocale}</legend>
        <div className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
          {(["ne", "en"] as const).map((value) => (
            <label key={value} className="inline-flex min-h-6 items-center gap-2">
              <input
                type="radio"
                name="preferredLocale"
                value={value}
                defaultChecked={preferredLocale === value}
                className="size-5"
              />
              <span lang={value}>{labels.localeNames[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium">{labels.preferredTheme}</legend>
        <div className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
          {(["system", "light", "dark"] as const).map((value) => (
            <label key={value} className="inline-flex min-h-6 items-center gap-2">
              <input
                type="radio"
                name="preferredTheme"
                value={value}
                defaultChecked={preferredTheme === value}
                className="size-5"
              />
              {labels.themeNames[value]}
            </label>
          ))}
        </div>
      </fieldset>
      <Status id={statusId} state={state} labels={labels} testId="preferences-message" />
      <button type="submit" className={button} disabled={pending}>
        {pending ? labels.saving : labels.save}
      </button>
    </form>
  );
}

export function DeleteAccountForm({
  locale,
  labels,
}: {
  locale: string;
  labels: ProfileFormLabels;
}) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(deleteAccount, {});
  const hydrated = useHydrated();
  const statusId = useId();
  return (
    <form
      action={action}
      className="space-y-4"
      aria-describedby={statusId}
      data-testid="delete-account-form"
      data-ready={hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      <label className="block">
        <span className="text-sm font-medium">{labels.password}</span>
        <input
          className={input}
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={256}
        />
      </label>
      <label className="flex min-h-6 items-start gap-2">
        <input type="checkbox" name="confirm" value="delete" required className="mt-0.5 size-5" />
        <span>{labels.deleteConfirm}</span>
      </label>
      <Status id={statusId} state={state} labels={labels} testId="delete-message" />
      <button type="submit" className={dangerButton} disabled={pending}>
        {pending ? labels.deleting : labels.deleteButton}
      </button>
    </form>
  );
}

/** After saving preferences in another language (a redirect), applies the saved theme here. */
export function ApplySavedTheme({ theme }: { theme: PreferredTheme }) {
  useEffect(() => applyTheme(theme), [theme]);
  return null;
}
