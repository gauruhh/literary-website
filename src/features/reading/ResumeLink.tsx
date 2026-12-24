"use client";

import { useSyncExternalStore } from "react";
import { Link } from "@/i18n/navigation";
import { parseResumePoint, RESUME_REQUEST_KEY, resumeKey } from "./resume";

const noopSubscribe = () => () => {};

/**
 * "Continue reading" on a work's page, shown only when this browser has a stored point for a
 * chapter the work still publishes. Rendered after hydration only (it depends on storage): it
 * takes the place of "Start reading" (WorkActions), so nothing on the page moves.
 */
export function ResumeLink({
  workId,
  workSlug,
  basePath = "/works",
  chapters,
  label,
  lang,
}: {
  workId: string;
  workSlug: string;
  /** "/works" (public) or "/account/read" (protected, C7). */
  basePath?: "/works" | "/account/read";
  chapters: readonly { slug: string; title: string }[];
  /** "Continue reading", in the interface language (client islands take strings as props). */
  label: string;
  lang: string | undefined;
}) {
  const stored = useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return localStorage.getItem(resumeKey(workId));
      } catch {
        return null;
      }
    },
    () => null,
  );
  const point = parseResumePoint(stored);
  const chapter = point ? chapters.find((item) => item.slug === point.chapter) : undefined;
  if (!point || !chapter) return null;
  return (
    <p className="work-resume" data-testid="resume">
      <Link
        href={`${basePath}/${workSlug}/${chapter.slug}`}
        onClick={() => {
          try {
            sessionStorage.setItem(RESUME_REQUEST_KEY, workId);
          } catch {
            /* storage unavailable: the link still opens the chapter */
          }
        }}
        className="button"
      >
        {label}:&nbsp;<span lang={lang}>{chapter.title}</span>
      </Link>
    </p>
  );
}
