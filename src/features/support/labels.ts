import "server-only";
import { getTranslations } from "next-intl/server";
import type { PictureLabels } from "./Pictures";

export async function pictureLabels(): Promise<PictureLabels> {
  const t = await getTranslations("Support.pictures");
  return {
    add: t("add"),
    hint: t("hint"),
    remove: t("remove"),
    picture: t("picture"),
    refused: t("refused"),
    tooMany: t("tooMany"),
  };
}
