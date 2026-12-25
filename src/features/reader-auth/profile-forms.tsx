"use client";

import { startTransition, useEffect, useId, useRef, useState } from "react";
import { THEME_STORAGE_KEY } from "@/components/layout/ThemeScript";
import { Avatar } from "@/components/ui/Avatar";
import type { ConnectionLabels } from "@/lib/react/use-connection";
import { useFormAction } from "@/lib/react/use-form-action";
import { Field, FormMessage, PasswordField, SubmitButton, type PasswordLabels } from "./fields";
import {
  deleteAccount,
  removeAvatar,
  updatePreferences,
  uploadAvatar,
  updateProfile,
  type ProfileFormState,
} from "./profile-actions";
import type { PreferredTheme, ProfileMessageKey } from "./profile-schema";

/*
 * Profile and data-rights forms (Phase 5 C2; look and states P7-7 B). Plain forms posting to
 * Server Actions (they work before hydration); `data-ready` marks hydration for the E2E tests.
 * Strings come as props.
 */

export type ProfileFormLabels = PasswordLabels & {
  displayName: string;
  displayNameHint: string;
  preferredLocale: string;
  localeNames: { ne: string; en: string };
  preferredTheme: string;
  themeNames: Record<PreferredTheme, string>;
  password: string;
  deleteOpen: string;
  deleteConfirm: string;
  save: string;
  saving: string;
  deleteButton: string;
  deleting: string;
  avatar: string;
  avatarHint: string;
  avatarUpload: string;
  avatarRemove: string;
  messages: Record<ProfileMessageKey, string>;
  connection: ConnectionLabels;
};

const FAILED: ProfileFormState = { message: "failed" };
const useProfileForm = (action: Parameters<typeof useFormAction<ProfileFormState>>[0]) =>
  useFormAction<ProfileFormState>(action, FAILED);
type ProfileFormApi = ReturnType<typeof useProfileForm>;

const said = (form: ProfileFormApi, labels: ProfileFormLabels, state = form.state) => ({
  message: state.message && !form.pending ? labels.messages[state.message] : undefined,
  ok: state.ok,
  connection: form.connection,
});

/** Tells the header that the name or picture it shows has changed (SiteNav). */
function useBadgeRefresh(state: ProfileFormState) {
  useEffect(() => {
    if (state.ok) window.dispatchEvent(new Event("reader-badge"));
  }, [state]);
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
  const form = useProfileForm(updateProfile);
  const statusId = useId();
  // What was typed stays after a refused attempt; after a saved one the page brings the new name.
  const [typed, setTyped] = useState(displayName);
  useBadgeRefresh(form.state);
  return (
    <form
      action={form.action}
      onSubmit={(event) => {
        setTyped(String(new FormData(event.currentTarget).get("displayName") ?? ""));
        form.onSubmit(event);
      }}
      className="account-form"
      aria-describedby={statusId}
      data-testid="profile-form"
      data-ready={form.hydrated ? "" : undefined}
    >
      <input type="hidden" name="locale" value={locale} />
      <Field
        label={labels.displayName}
        hint={labels.displayNameHint}
        name="displayName"
        autoComplete="nickname"
        required
        maxLength={60}
        defaultValue={typed}
        invalid={form.state.message === "invalidInput"}
      />
      <FormMessage
        id={statusId}
        testId="profile-message"
        said={said(form, labels)}
        labels={labels}
      />
      <SubmitButton pending={form.pending} label={labels.save} pendingLabel={labels.saving} />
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
  labels,
}: {
  locale: string;
  preferredLocale: "ne" | "en";
  preferredTheme: PreferredTheme;
  labels: ProfileFormLabels;
}) {
  const form = useProfileForm(updatePreferences);
  const { state } = form;
  const statusId = useId();
  // The answers last sent: React puts an answered form back to its defaults.
  const [sent, setSent] = useState({ locale: preferredLocale, theme: preferredTheme });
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
      <FormMessage
        id={statusId}
        testId="preferences-message"
        said={said(form, labels)}
        labels={labels}
      />
      <SubmitButton pending={form.pending} label={labels.save} pendingLabel={labels.saving} />
    </form>
  );
}

/**
 * Deleting the account opens on a deliberate press (ACCT-03), asks for the password and a tick,
 * and is checked again on the server.
 */
export function DeleteAccountForm({
  locale,
  labels,
}: {
  locale: string;
  labels: ProfileFormLabels;
}) {
  const form = useProfileForm(deleteAccount);
  const statusId = useId();
  return (
    // An answer keeps it open, also when the page came back without script.
    <details className="delete-account" open={form.state.message ? true : undefined}>
      <summary className="button button-danger" data-testid="delete-open">
        {labels.deleteOpen}
      </summary>
      <form
        action={form.action}
        onSubmit={form.onSubmit}
        className="account-form"
        aria-describedby={statusId}
        data-testid="delete-account-form"
        data-ready={form.hydrated ? "" : undefined}
      >
        <input type="hidden" name="locale" value={locale} />
        <PasswordField
          label={labels.password}
          labels={labels}
          name="password"
          autoComplete="current-password"
          invalid={form.state.message === "deletePasswordWrong"}
        />
        <label className="tick">
          <input type="checkbox" name="confirm" value="delete" required />
          <span>{labels.deleteConfirm}</span>
        </label>
        <FormMessage
          id={statusId}
          testId="delete-message"
          said={said(form, labels)}
          labels={labels}
        />
        <SubmitButton
          pending={form.pending}
          label={labels.deleteButton}
          pendingLabel={labels.deleting}
          className="button-danger"
        />
      </form>
    </details>
  );
}

/** Longest side the browser shrinks a chosen photo to before sending it (the server re-encodes). */
const AVATAR_UPLOAD_SIDE = 512;

/**
 * A chosen photo, made small in the browser: phone photos are far over the 1 MB a Server Action
 * accepts. Only a convenience: the server validates and re-encodes whatever arrives.
 */
async function shrinkForUpload(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, AVATAR_UPLOAD_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.9),
  );
  if (!blob) throw new Error("encode");
  // Browsers that cannot encode WebP return PNG: both are accepted.
  return new File([blob], blob.type === "image/webp" ? "avatar.webp" : "avatar.png", {
    type: blob.type,
  });
}

/** The reader's picture: shown beside their comments and in the header; a letter without one. */
export function AvatarForm({
  locale,
  src,
  initial,
  labels,
}: {
  locale: string;
  /** This site's address for the reader's own picture, or null without one. */
  src: string | null;
  initial: string | null;
  labels: ProfileFormLabels;
}) {
  const upload = useProfileForm(uploadAvatar);
  const remove = useProfileForm(removeAvatar);
  const [unreadable, setUnreadable] = useState(false);
  const [preparing, setPreparing] = useState(false);
  // The later answer is the one to show, whichever of the two forms it came from.
  const [last, setLast] = useState<"upload" | "remove">("upload");
  const picker = useRef<HTMLFormElement>(null);
  const statusId = useId();
  const hintId = useId();
  const inputId = useId();
  const active = last === "upload" ? upload : remove;
  const busy = preparing || upload.pending;
  useBadgeRefresh(upload.state);
  useBadgeRefresh(remove.state);
  // Same address, new picture: a changed key makes the browser ask for it again.
  const [version, setVersion] = useState(0);
  const [seen, setSeen] = useState(upload.state);
  if (seen !== upload.state) {
    setSeen(upload.state);
    if (upload.state.ok) setVersion(version + 1);
  }

  return (
    <div
      className="avatar-form"
      data-testid="avatar-form"
      data-ready={upload.hydrated ? "" : undefined}
    >
      <div data-testid={src ? "avatar-image" : "avatar-initial"}>
        <Avatar key={version} src={src} initial={initial} size="large" />
      </div>
      <form
        ref={picker}
        className="account-form"
        aria-describedby={statusId}
        onSubmit={(event) => {
          event.preventDefault();
          const chosen = new FormData(event.currentTarget).get("avatar");
          if (busy || !(chosen instanceof File) || chosen.size === 0) return;
          setLast("upload");
          setUnreadable(false);
          if (!upload.online()) return;
          setPreparing(true);
          void shrinkForUpload(chosen)
            .then((small) => {
              const data = new FormData();
              data.set("locale", locale);
              data.set("avatar", small);
              startTransition(() => upload.action(data));
              picker.current?.reset();
            })
            .catch(() => setUnreadable(true))
            .finally(() => setPreparing(false));
        }}
      >
        <div className="field">
          <label htmlFor={inputId}>{labels.avatar}</label>
          <input
            id={inputId}
            className="file-field"
            type="file"
            name="avatar"
            accept="image/jpeg,image/png,image/webp"
            required
            aria-describedby={hintId}
          />
          <p id={hintId} className="field-hint">
            {labels.avatarHint}
          </p>
        </div>
        <FormMessage
          id={statusId}
          testId="avatar-message"
          said={
            unreadable
              ? { message: labels.messages.avatarInvalid, connection: null }
              : said(active, labels)
          }
          labels={labels}
        />
        <SubmitButton
          pending={busy}
          label={labels.avatarUpload}
          pendingLabel={labels.saving}
          disabled={!upload.hydrated}
        />
      </form>
      {src ? (
        <form
          action={remove.action}
          onSubmit={(event) => {
            setLast("remove");
            setUnreadable(false);
            remove.onSubmit(event);
          }}
        >
          <input type="hidden" name="locale" value={locale} />
          <SubmitButton
            pending={remove.pending}
            label={labels.avatarRemove}
            pendingLabel={labels.saving}
            className="button-quiet"
          />
        </form>
      ) : null}
    </div>
  );
}

/** After saving preferences in another language (a redirect), applies the saved theme here. */
export function ApplySavedTheme({ theme }: { theme: PreferredTheme }) {
  useEffect(() => applyTheme(theme), [theme]);
  return null;
}
