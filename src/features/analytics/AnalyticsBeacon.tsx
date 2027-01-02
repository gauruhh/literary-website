"use client";

import { useEffect, useRef } from "react";
import { CHOICE_EVENT, readChoice } from "../consent/choice";
import {
  BEACON_PATH,
  beaconBody,
  mayCount,
  READING_END_EVENT,
  referrerHost,
  type BeaconTarget,
} from "./beacon";

// The referring site is reported once per page load, with its first view (a later in-site
// navigation keeps document.referrer unchanged and must not repeat it).
let referrerReported = false;

/**
 * Phase 6 beacon (plan section 3): one `view` after the page has loaded, in idle time, and,
 * on reading pages, one `read` the first time the end of the text comes into view (an estimated
 * read, D2), or a paged reader shows its last page. Nothing is sent before the reader has agreed to
 * optional analytics (owner, 2026-12-28), after they have taken that back, with Do Not Track or
 * Global Privacy Control (D1), or while the page is prerendered. Agreeing counts the page that is
 * open; the visit before it is not made up for.
 *
 * `end` renders the end-of-text marker where the component is placed: put it right after the
 * text.
 */
export function AnalyticsBeacon({
  kind,
  locale,
  work,
  collection,
  end = false,
}: BeaconTarget & { end?: boolean }) {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    const win = window as Window & { doNotTrack?: string | null };
    if (!mayCount(nav, win.doNotTrack)) return;
    const target: BeaconTarget = { kind, locale, work, collection };
    // Asked every time: the choice may have changed, in this tab or in another one.
    const agreed = () => readChoice(document.cookie) === "all";
    const send = (event: "view" | "read", referrer?: string) =>
      agreed() &&
      nav.sendBeacon(BEACON_PATH, beaconBody(target, event, referrer, nav.maxTouchPoints > 1));

    let stopped = false;
    let started = false;
    let read = false;
    let observer: IntersectionObserver | undefined;
    const onEnd = () => {
      if (read || stopped) return;
      read = true;
      observer?.disconnect();
      send("read");
    };
    const start = () => {
      if (stopped || started || !agreed()) return;
      started = true;
      let referrer: string | undefined;
      if (!referrerReported) {
        referrerReported = true;
        referrer = referrerHost(document.referrer, location.host);
      }
      send("view", referrer);
      if (!work) return;
      document.addEventListener(READING_END_EVENT, onEnd);
      if (marker.current) {
        observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) onEnd();
        });
        observer.observe(marker.current);
      }
    };
    const idle = () =>
      "requestIdleCallback" in window ? window.requestIdleCallback(start) : setTimeout(start, 1);
    const afterLoad = () => {
      if (document.readyState === "complete") idle();
      else window.addEventListener("load", idle, { once: true });
    };
    const doc = document as Document & { prerendering?: boolean };
    if (doc.prerendering)
      document.addEventListener("prerenderingchange", afterLoad, { once: true });
    else afterLoad();
    window.addEventListener(CHOICE_EVENT, afterLoad);

    return () => {
      stopped = true;
      observer?.disconnect();
      document.removeEventListener(READING_END_EVENT, onEnd);
      document.removeEventListener("prerenderingchange", afterLoad);
      window.removeEventListener("load", idle);
      window.removeEventListener(CHOICE_EVENT, afterLoad);
    };
  }, [kind, locale, work, collection]);

  return end ? (
    <span ref={marker} aria-hidden="true" className="block h-px" data-testid="reading-end" />
  ) : null;
}
