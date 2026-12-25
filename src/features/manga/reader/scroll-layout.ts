import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";

/*
 * The scroll layout's place in the chapter (P7-6 A, owner 2026-12-25): which page is being read,
 * and keeping it where it is while pages above it get their real height (an HTML or PDF page's
 * shape is known only once it has loaded) or the phone is turned.
 */

/** Scrolling this far after the reader was put at a page means the reader has moved on (px). */
const MOVED = 48;

type Options = {
  active: boolean;
  /** The reader fills the screen and scrolls itself. */
  expanded: boolean;
  rootRef: RefObject<HTMLElement | null>;
  stageRef: RefObject<HTMLElement | null>;
  /** The current zoom: the reader keeps the point in view itself when it changes. */
  zoom: number;
  onPage: (index: number) => void;
  onScroll: () => void;
};

const pagesOf = (stage: HTMLElement | null) =>
  stage ? [...stage.querySelectorAll<HTMLElement>("[data-reader-page]")] : [];

export function useScrollLayout({
  active,
  expanded,
  rootRef,
  stageRef,
  zoom,
  onPage,
  onScroll,
}: Options) {
  /** The page put at the top (opening, the page selector), until the reader scrolls on. */
  const held = useRef<{ index: number; at: number } | null>(null);
  /** The page in the middle of the screen, and where in it (0 to 1). */
  const place = useRef<{ index: number; within: number } | null>(null);
  const calls = useRef({ onPage, onScroll });
  useLayoutEffect(() => {
    calls.current = { onPage, onScroll };
  }, [onPage, onScroll]);

  const scrollTop = useCallback(
    () => (expanded ? (rootRef.current?.scrollTop ?? 0) : window.scrollY),
    [expanded, rootRef],
  );
  const scrollBy = useCallback(
    (distance: number) => {
      const options = { top: distance, behavior: "instant" } as const;
      if (expanded) rootRef.current?.scrollBy(options);
      else window.scrollBy(options);
    },
    [expanded, rootRef],
  );

  /** Where the middle of the screen is, now. */
  const look = useCallback(() => {
    const pages = pagesOf(stageRef.current);
    const box = stageRef.current?.getBoundingClientRect();
    if (!pages.length || !box || box.height === 0) return null;
    const middle = window.innerHeight / 2;
    // The first page that ends below the middle (they are in order, so half are ruled out at once).
    let low = 0;
    let high = pages.length - 1;
    while (low < high) {
      const half = (low + high) >> 1;
      if (pages[half]!.getBoundingClientRect().bottom > middle) high = half;
      else low = half + 1;
    }
    const page = pages[low]!.getBoundingClientRect();
    place.current = { index: low, within: page.height ? (middle - page.top) / page.height : 0 };
    // A short last page may never reach the middle: at the end of the pages, it is the one shown.
    return box.bottom <= window.innerHeight + 1 ? pages.length - 1 : low;
  }, [stageRef]);

  /** Puts a page at the top of the screen; it stays the current one until the reader scrolls. */
  const goTo = useCallback(
    (index: number) => {
      const page = pagesOf(stageRef.current)[index];
      if (!page) return;
      page.scrollIntoView({ block: "start", behavior: "instant" });
      look();
      held.current = { index, at: scrollTop() };
    },
    [stageRef, look, scrollTop],
  );

  useEffect(() => {
    if (!active) return;
    const pages = pagesOf(stageRef.current);
    const sizes = new Map<Element, { width: number; height: number }>();
    let frame = 0;
    const follow = () => {
      frame = 0;
      // The phone was just turned: the pages have a new size, and the browser moved the screen to
      // some other page. The place is put back below, from where it was, before it is read again.
      const known = pages[0] && sizes.get(pages[0]);
      if (known && Math.abs(known.width - pages[0]!.getBoundingClientRect().width) > 1) return;
      const shown = look();
      if (shown === null) return;
      if (held.current && Math.abs(scrollTop() - held.current.at) < MOVED) return;
      held.current = null;
      calls.current.onPage(shown);
    };
    const scrolled = () => {
      if (!frame) frame = requestAnimationFrame(follow);
      calls.current.onScroll();
    };
    // Captured on the document: the page scrolls, or in full screen the reader itself.
    document.addEventListener("scroll", scrolled, { capture: true, passive: true });

    // Before each paint: a page that changed height above the page being read moves nothing. A new
    // zoom starts afresh (this effect runs again): the reader itself keeps the point in view.
    const observer = new ResizeObserver((entries) => {
      const current = held.current?.index ?? place.current?.index ?? 0;
      let grown = 0;
      let turned = false;
      for (const entry of entries) {
        const { width, height } = entry.target.getBoundingClientRect();
        const before = sizes.get(entry.target);
        sizes.set(entry.target, { width, height });
        if (!before) continue;
        if (Math.abs(before.width - width) > 1) turned = true;
        else if (pages.indexOf(entry.target as HTMLElement) < current) {
          grown += height - before.height;
        }
      }
      if (turned && held.current) goTo(held.current.index);
      else if (turned && place.current && place.current.within >= 0) {
        // The phone was turned or the window resized: the same point of the same page.
        const page = pages[place.current.index]?.getBoundingClientRect();
        if (page) {
          scrollBy(page.top + place.current.within * page.height - window.innerHeight / 2);
        }
      } else if (grown !== 0) {
        scrollBy(grown);
        if (held.current) held.current.at = scrollTop();
      }
    });
    pages.forEach((page) => observer.observe(page));
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener("scroll", scrolled, { capture: true });
      observer.disconnect();
    };
  }, [active, zoom, stageRef, look, goTo, scrollTop, scrollBy]);

  return goTo;
}
