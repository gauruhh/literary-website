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
    try {
      if (sessionStorage.getItem(RESUME_REQUEST_KEY) === workId) {
        sessionStorage.removeItem(RESUME_REQUEST_KEY);
        const point = parseResumePoint(localStorage.getItem(key));
        if (point?.chapter === chapter && point.scroll > 0) {
          const range = document.documentElement.scrollHeight - window.innerHeight;
          window.scrollTo({ top: point.scroll * range, behavior: "instant" });
        }
      }
    } catch {
      /* storage unavailable */
    }

    let pending = false;
    const save = () => {
      pending = false;
      // "Start from the beginning" (#start) keeps the saved place until the reader scrolls.
      if (location.hash === "#start" && !window.scrollY) return;
      try {
        const scroll = scrollFraction(
          window.scrollY,
          document.documentElement.scrollHeight,
          window.innerHeight,
        );
        localStorage.setItem(key, JSON.stringify({ chapter, scroll }));
      } catch {
        /* storage full or unavailable: resuming is a convenience */
      }
    };
    const onScroll = () => {
      if (pending) return;
      pending = true;
      window.setTimeout(save, 500);
    };
    save();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", save);
    };
  }, [workId, chapter]);
  return null;
}
