import "server-only";
import { getTranslations } from "next-intl/server";
import type { AccountFormLabels, SignUpLabels } from "./forms";
import type { ProfileFormLabels } from "./profile-forms";
import type { ProfileMessageKey } from "./profile-schema";
import type { AccountMessageKey } from "./schema";

const MESSAGE_KEYS = [
  "invalidInput",
  "passwordRule",
  "passwordsDiffer",
  "signInFailed",
  "rateLimited",
  "unavailable",
  "checkEmail",
  "resetSent",
  "failed",
] as const satisfies readonly AccountMessageKey[];

type ButtonKey = "signIn" | "signUp" | "sendReset" | "savePassword";
const PENDING: Record<ButtonKey, "signingIn" | "signingUp" | "sending" | "saving"> = {
  signIn: "signingIn",
  signUp: "signingUp",
  sendReset: "sending",
  savePassword: "saving",
};

/** The strings a reader account form needs, in the page's locale (passed as props). */
export async function accountFormLabels(button: ButtonKey): Promise<AccountFormLabels> {
  const t = await getTranslations("Account");
  return {
    email: t("email"),
    password: t("password"),
    newPassword: t("newPassword"),
    confirmPassword: t("confirmPassword"),
    displayName: t("displayName"),
    displayNameHint: t("displayNameHint"),
    passwordHint: t("passwordHint"),
    website: t("website"),
    submit: t(button),
    submitting: t(PENDING[button]),
    messages: Object.fromEntries(MESSAGE_KEYS.map((key) => [key, t(key)])) as Record<
      AccountMessageKey,
      string
    >,
  };
}

/** The sign-up form's strings, with those of its answer page (AUTH-03). */
export async function signUpLabels(): Promise<SignUpLabels> {
  const t = await getTranslations("Account");
  return {
    ...(await accountFormLabels("signUp")),
    enteredEmail: t("enteredEmail"),
    checkSpam: t("checkSpam"),
    differentEmail: t("differentEmail"),
  };
}

const PROFILE_MESSAGE_KEYS = [
  "invalidInput",
  "unavailable",
  "failed",
  "rateLimited",
  "saved",
  "deletePasswordWrong",
  "deleteConfirmMissing",
  "avatarSaved",
  "avatarRemoved",
  "avatarInvalid",
] as const satisfies readonly ProfileMessageKey[];

/** The strings the profile and data-rights forms need (Phase 5 C2). */
export async function profileFormLabels(): Promise<ProfileFormLabels> {
  const t = await getTranslations("Account");
  return {
    displayName: t("displayName"),
    displayNameHint: t("displayNameHint"),
    preferredLocale: t("preferredLocale"),
    localeNames: { ne: t("localeNe"), en: t("localeEn") },
    preferredTheme: t("preferredTheme"),
    themeNames: { system: t("themeSystem"), light: t("themeLight"), dark: t("themeDark") },
    password: t("password"),
    deleteConfirm: t("deleteConfirm"),
    save: t("save"),
    saving: t("saving"),
    deleteButton: t("deleteButton"),
    deleting: t("deleting"),
    avatar: t("avatar"),
    avatarHint: t("avatarHint"),
    avatarUpload: t("avatarUpload"),
    avatarRemove: t("avatarRemove"),
    avatarAlt: t("avatarAlt"),
    messages: Object.fromEntries(PROFILE_MESSAGE_KEYS.map((key) => [key, t(key)])) as Record<
      ProfileMessageKey,
      string
    >,
  };
}
