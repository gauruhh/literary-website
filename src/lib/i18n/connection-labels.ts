import "server-only";
import { getTranslations } from "next-intl/server";
import type { ConnectionLabels } from "@/lib/react/use-connection";

/** The offline and reconnected messages, passed to the islands that act over the network. */
export async function connectionLabels(locale?: "ne" | "en"): Promise<ConnectionLabels> {
  const t = await (locale
    ? getTranslations({ locale, namespace: "Connection" })
    : getTranslations("Connection"));
  return { offline: t("offline"), back: t("back") };
}
