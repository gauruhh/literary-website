import "server-only";
import { getTranslations } from "next-intl/server";
import type { AccountFormLabels } from "./forms";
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
