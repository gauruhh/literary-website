import "server-only";
import { getTranslations } from "next-intl/server";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import type { AccountFormLabels, EmailSentLabels, SignInLabels } from "./forms";
import type { AccountMessageKey } from "./messages";
import type { ProfileFormLabels } from "./profile-forms";
import type { ProfileMessageKey } from "./profile-schema";

const MESSAGE_KEYS = [
  "invalidInput",
  "passwordRule",
  "passwordsDiffer",
  "signInFailed",
  "rateLimited",
  "unavailable",
  "checkEmail",
  "resetSent",
  "ageMissing",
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
    showPassword: t("showPassword"),
    hidePassword: t("hidePassword"),
    displayName: t("displayName"),
    displayNameHint: t("displayNameHint"),
    passwordRules: [t("ruleLength"), t("ruleLetters"), t("ruleDigit")],
    website: t("website"),
    submit: t(button),
    submitting: t(PENDING[button]),
    messages: Object.fromEntries(MESSAGE_KEYS.map((key) => [key, t(key)])) as Record<
      AccountMessageKey,
      string
    >,
    connection: await connectionLabels(),
  };
}

/** Sign-in also offers the confirmation email again after a refusal (AUTH-04). */
export async function signInLabels(): Promise<SignInLabels> {
  const t = await getTranslations("Account");
  return {
    ...(await accountFormLabels("signIn")),
    resend: t("resendConfirmation"),
    resendWait: t("resendWait"),
  };
}

/** The strings of a form that ends with an email, with those of its answer (AUTH-03, AUTH-04). */
export async function emailSentLabels(button: "signUp" | "sendReset"): Promise<EmailSentLabels> {
  const t = await getTranslations("Account");
  return {
    ...(await accountFormLabels(button)),
    enteredEmail: t("enteredEmail"),
    checkSpam: t("checkSpam"),
    differentEmail: t("differentEmail"),
    resend: t("resend"),
    resendWait: t("resendWait"),
  };
}

const PROFILE_MESSAGE_KEYS = [
  "invalidInput",
  "unavailable",
  "failed",
  "rateLimited",
  "saved",
  "deletePasswordWrong",
  "deleteNotDone",
  "deleteLimited",
  "deletePartly",
  "deleteUnknown",
  "avatarRemoved",
  "avatarInvalid",
] as const satisfies readonly ProfileMessageKey[];

/** The strings the profile and data-rights forms need (Phase 5 C2). */
export async function profileFormLabels(): Promise<ProfileFormLabels> {
  const t = await getTranslations("Account");
  return {
    displayName: t("displayName"),
    displayNameShown: t("displayNameShown"),
    preferredLocale: t("preferredLocale"),
    localeNames: { ne: t("localeNe"), en: t("localeEn") },
    preferredTheme: t("preferredTheme"),
    emailNotifications: t("emailNotifications"),
    replyEmails: t("replyEmails"),
    replyEmailsHint: t("replyEmailsHint"),
    themeNames: { system: t("themeSystem"), light: t("themeLight"), dark: t("themeDark") },
    password: t("password"),
    showPassword: t("showPassword"),
    hidePassword: t("hidePassword"),
    deletePassword: t("deletePassword"),
    saving: t("saving"),
    deleteButton: t("deleteButton"),
    deleting: t("deleting"),
    avatarHint: t("avatarHint"),
    avatarRemove: t("avatarRemove"),
    remove: t("remove"),
    changePicture: t("changePicture"),
    addPicture: t("addPicture"),
    undoPicture: t("undoPicture"),
    pictureChosen: t("pictureChosen"),
    removeTitle: t("removeTitle"),
    removeText: t("removeText"),
    keepPicture: t("keepPicture"),
    saveChanges: t("saveChanges"),
    cancel: t("cancel"),
    leaveTitle: t("leaveTitle"),
    leaveText: t("leaveText"),
    leave: t("leave"),
    stay: t("stay"),
    messages: Object.fromEntries(PROFILE_MESSAGE_KEYS.map((key) => [key, t(key)])) as Record<
      ProfileMessageKey,
      string
    >,
    connection: await connectionLabels(),
  };
}
