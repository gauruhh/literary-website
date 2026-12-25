import type { IconName } from "@/components/ui/Icon";
import type { PublicationStatus } from "@/features/publishing/queries";
import type { WorkKind } from "./schema";

/** Icons and short words for works in the Studio's lists. */
export const KIND_ICON: Record<WorkKind, IconName> = {
  poem: "feather",
  story: "book",
  essay: "pen",
  manga: "panels",
  illustrated: "picture",
  pdf: "download",
};

export const SHORT_STATUS: Record<PublicationStatus, string> = {
  draft: "Draft",
  published: "Published",
  changed: "Published, changes waiting",
};
