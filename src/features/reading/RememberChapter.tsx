"use client";

import { useEffect } from "react";
import { RESUME_REQUEST_KEY, parseResumePoint, resumeKey, scrollFraction } from "./resume";

/**
 * Records the chapter and scroll position in this browser (Phase 4 R3), and restores the
 * scroll when the reader arrived through "Continue reading". Renders nothing.
 */
export function RememberChapter({ workId, chapter }: { workId: string; chapter: string }) {
  useEffect(() => {
    const key = resumeKey(workId);
    const root = document.documentElement;
    try {
      if (sessionStorage.getItem(RESUME_REQUEST_KEY) === workId) {
        sessionStorage.removeItem(RESUME_REQUEST_KEY);
        const point = parseResumePoint(localStorage.getItem(key));
        if (point?.chapter === chapter && point.scroll > 0) {
          const range = root.scrollHeight - innerHeight;
          scrollTo({ top: point.scroll * range, behavior: "instant" });
        }
      }
    } catch {
      /* storage unavailable */
    }

    let timer: ReturnType<typeof setTimeout> | 0 = 0;
    const save = () => {
      timer = 0;
      // "Start from the beginning" (#start) keeps the saved place until the reader scrolls.
      if (location.hash === "#start" && !scrollY) return;
      try {
        const scroll = scrollFraction(scrollY, root.scrollHeight, innerHeight);
        localStorage.setItem(key, JSON.stringify({ chapter, scroll }));
      } catch {
        /* storage full or unavailable: resuming is a convenience */
      }
    };
    const onScroll = () => {
      timer ||= setTimeout(save, 500);
    };
    save();
    addEventListener("scroll", onScroll); // scroll events cannot be cancelled: no `passive` needed
    addEventListener("pagehide", save);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("pagehide", save);
    };
  }, [workId, chapter]);
  return null;
}
