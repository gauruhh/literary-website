import type { IconName } from "@/components/ui/Icon";
import type { PublicationStatus } from "@/features/publishing/queries";
import { KIND_LABELS, LANG_LABELS, type WorkKind, type WorkLang } from "./schema";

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

/** "Poem · Nepali", and "protected" when the text needs a key. */
export const describeWork = (work: { kind: WorkKind; lang: WorkLang; accessLevel: string }) =>
  [
    KIND_LABELS[work.kind],
    LANG_LABELS[work.lang],
    ...(work.accessLevel === "protected" ? ["protected"] : []),
  ].join(" · ");
