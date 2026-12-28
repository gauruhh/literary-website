"use client";

import { useEffect, useId, useRef, useState } from "react";
import { THEME_STORAGE_KEY } from "@/components/layout/ThemeScript";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { useFormAction } from "@/lib/react/use-form-action";
import { FormMessage, PasswordField, SubmitButton, type PasswordLabels } from "./fields";
import { deleteAccount, updatePreferences, type ProfileFormState } from "./profile-actions";
import type { PreferredTheme, ProfileMessageKey } from "./profile-schema";

/*
 * Preferences and data-rights forms (Phase 5 C2; look and states P7-7 B; the name and picture are
 * in ProfileEditor). Plain forms posting to
 * Server Actions (they work before hydration); `data-ready` marks hydration for the E2E tests.
 * Strings come as props.
 */

export type ProfileFormLabels = PasswordLabels & {
  displayName: string;
  displayNameShown: string;
  preferredLocale: string;
  localeNames: { ne: string; en: string };
  preferredTheme: string;
  emailNotifications: string;
  replyEmails: string;
  replyEmailsHint: string;
  themeNames: Record<PreferredTheme, string>;
  password: string;
  deletePassword: string;
  saving: string;
  deleteButton: string;
  deleting: string;
  avatarHint: string;
  avatarRemove: string;
  remove: string;
  changePicture: string;
  addPicture: string;
  undoPicture: string;
  pictureChosen: string;
  removeTitle: string;
  removeText: string;
  keepPicture: string;
  saveChanges: string;
  cancel: string;
  leaveTitle: string;
  leaveText: string;
  leave: string;
  stay: string;
  messages: Record<ProfileMessageKey, string>;
  connection: ConnectionLabels;
};

const FAILED: ProfileFormState = { message: "failed" };
export const useProfileForm = (action: Parameters<typeof useFormAction<ProfileFormState>>[0]) =>
  useFormAction<ProfileFormState>(action, FAILED);
type ProfileFormApi = ReturnType<typeof useProfileForm>;

export const said = (form: ProfileFormApi, labels: ProfileFormLabels, state = form.state) => ({
  message: state.message && !form.pending ? labels.messages[state.message] : undefined,
  ok: state.ok,
  connection: form.connection,
});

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

/** One question with a few answers, all visible. */
function Choice<Value extends string>({
  name,
  legend,
  options,
  chosen,
}: {
  name: string;
  legend: string;
  options: readonly { value: Value; label: string; lang?: string }[];
  chosen: Value;
}) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      <div>
        {options.map(({ value, label, lang }) => (
          <label key={value}>
            <input type="radio" name={name} value={value} defaultChecked={chosen === value} />
            <span lang={lang}>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function PreferencesForm({
  locale,
  preferredLocale,
  preferredTheme,
  replyEmails,
  labels,
}: {
  locale: string;
  preferredLocale: "ne" | "en";
  preferredTheme: PreferredTheme;
  /** Null: not asked (there are no reply emails yet). */
  replyEmails: boolean | null;
  labels: ProfileFormLabels;
}) {
  const form = useProfileForm(updatePreferences);
  const { state } = form;
  const statusId = useId();
  // The answers last sent: React puts an answered form back to its defaults.
  const [sent, setSent] = useState({
    locale: preferredLocale,
    theme: preferredTheme,
    replies: replyEmails === true,
  });
  useEffect(() => {
    if (state.ok && state.theme) applyTheme(state.theme);
  }, [state]);

  return (
    <form
      action={form.action}
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        setSent({
          locale: data.get("preferredLocale") === "en" ? "en" : "ne",
          theme: (data.get("preferredTheme") as PreferredTheme | null) ?? "system",
          replies: data.get("replyEmails") === "on",
        });
        form.onSubmit(event);
      }}
      className="account-form"
      aria-describedby={statusId}
      data-testid="preferences-form"
      data-ready={form.hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      <Choice
        name="preferredLocale"
        legend={labels.preferredLocale}
        chosen={sent.locale}
        options={(["ne", "en"] as const).map((value) => ({
          value,
          label: labels.localeNames[value],
          lang: value,
        }))}
      />
      <Choice
        name="preferredTheme"
        legend={labels.preferredTheme}
        chosen={sent.theme}
        options={(["system", "light", "dark"] as const).map((value) => ({
          value,
          label: labels.themeNames[value],
        }))}
      />
      {replyEmails === null ? null : (
        <fieldset className="choice check-choice" id="reply-emails">
          <legend>{labels.emailNotifications}</legend>
          <input type="hidden" name="replyEmailsAsked" value="1" />
          <label className="check">
            <input
              type="checkbox"
              name="replyEmails"
              value="on"
              defaultChecked={sent.replies}
              aria-describedby={`${statusId}-replies`}
            />
            <span>{labels.replyEmails}</span>
          </label>
          <p id={`${statusId}-replies`} className="field-hint">
            {labels.replyEmailsHint}
          </p>
        </fieldset>
      )}
      <FormMessage
        id={statusId}
        testId="preferences-message"
        said={said(form, labels)}
        labels={labels}
      />
      <SubmitButton
        pending={form.pending}
        label={labels.saveChanges}
        pendingLabel={labels.saving}
      />
    </form>
  );
}

// A request that broke off on the way may still have been carried out.
const UNKNOWN: ProfileFormState = { message: "deleteUnknown" };

/**
 * The last step before an account is deleted (the owner's design 08, 2026-12-28): the password once
 * more, and two buttons, the safe one first. Pressing the other with the right password is the
 * confirmation. The page around it says what goes and what stays.
 */
export function DeleteAccountForm({
  locale,
  labels,
}: {
  locale: string;
  labels: ProfileFormLabels;
}) {
  const form = useFormAction<ProfileFormState>(deleteAccount, UNKNOWN);
  const statusId = useId();
  return (
    <form
      action={form.action}
      onSubmit={form.onSubmit}
      className="account-form delete-form"
      aria-describedby={statusId}
      data-testid="delete-account-form"
      data-ready={form.hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      <PasswordField
        label={labels.deletePassword}
        labels={labels}
        name="password"
        autoComplete="current-password"
        invalid={form.state.message === "deletePasswordWrong"}
      />
      <FormMessage
        id={statusId}
        testId="delete-message"
        said={said(form, labels)}
        labels={labels}
      />
      <div className="delete-actions">
        <a href={`/${locale}/account/privacy`} className="button button-quiet button-wide">
          {labels.cancel}
        </a>
        <SubmitButton
          pending={form.pending}
          label={labels.deleteButton}
          pendingLabel={labels.deleting}
          className="button-delete button-wide"
        />
      </div>
    </form>
  );
}

/**
 * After saving preferences in another language (a redirect): the page is a new one and the button
 * that was pressed is gone, so the notice takes the focus and is read out, and the saved theme is
 * applied here.
 */
export function SavedNotice({ theme, text }: { theme: PreferredTheme; text: string }) {
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    applyTheme(theme);
    notice.current?.focus();
  }, [theme]);
  return (
    <p
      ref={notice}
      role="status"
      tabIndex={-1}
      className="access-notice"
      data-testid="account-notice"
    >
      {text}
    </p>
  );
}
